package main

import (
	"container/heap"
	"context"
	"errors"
	"net/http"
	"strings"
	"sync"
	"sync/atomic"
	"time"
)

// Priority tiers: lower numeric value = higher execution priority.
const (
	PriorityCritical = 0 // Order Confirm, Promo Verify, Checkout Data, Auth
	PriorityHigh     = 1 // Admin Writes, D1 Queries, Live Reviews
	PriorityLow      = 2 // Order Tracker (always yields), Public Fallbacks
)

var (
	ErrQueueFull      = errors.New("server busy: priority queue full")
	ErrQueueClosed    = errors.New("scheduler shutting down")
	ErrRequestTimeout = errors.New("request timed out waiting in queue")
)

// ClassifyPriority maps a request path to its execution priority tier.
func ClassifyPriority(path string) int {
	p := strings.ToLower(strings.TrimSpace(path))
	switch {
	case strings.HasPrefix(p, "/save-order"),
		strings.HasPrefix(p, "/verify-promo"),
		strings.HasPrefix(p, "/checkout-data"),
		strings.HasPrefix(p, "/verify-payment"),
		strings.HasPrefix(p, "/admin-login"),
		strings.HasPrefix(p, "/verify-admin-otp"),
		strings.HasPrefix(p, "/verify-token"):
		return PriorityCritical
	case strings.HasPrefix(p, "/track-order"),
		strings.HasPrefix(p, "/public-reviews"),
		strings.HasPrefix(p, "/public-data"):
		return PriorityLow
	default:
		return PriorityHigh // includes /search-products, admin writes, /d1-query, /save-review
	}
}

type queuedTask struct {
	priority int
	seq      uint64
	ctx      context.Context
	fn       func(context.Context)
	done     chan struct{}
	index    int
}

type taskHeap []*queuedTask

func (h taskHeap) Len() int { return len(h) }
func (h taskHeap) Less(i, j int) bool {
	if h[i].priority != h[j].priority {
		return h[i].priority < h[j].priority
	}
	return h[i].seq < h[j].seq
}
func (h taskHeap) Swap(i, j int) {
	h[i], h[j] = h[j], h[i]
	h[i].index = i
	h[j].index = j
}
func (h *taskHeap) Push(x any) {
	it := x.(*queuedTask)
	it.index = len(*h)
	*h = append(*h, it)
}
func (h *taskHeap) Pop() any {
	old := *h
	n := len(old)
	it := old[n-1]
	old[n-1] = nil
	it.index = -1
	*h = old[:n-1]
	return it
}

// SchedulerStats exposes real-time RAM queue & CPU worker metrics.
type SchedulerStats struct {
	MaxWorkers       int    `json:"max_workers"`
	MaxQueue         int    `json:"max_queue"`
	ActiveWorkers    int64  `json:"active_workers"`
	QueuedCount      int64  `json:"queued_count"`
	ServedCritical   uint64 `json:"served_critical"`
	ServedHigh       uint64 `json:"served_high"`
	ServedLow        uint64 `json:"served_low"`
	RejectedFull     uint64 `json:"rejected_full"`
	DroppedCancelled uint64 `json:"dropped_cancelled"`
	CacheHits        uint64 `json:"ram_cache_hits"`
	CacheMisses      uint64 `json:"ram_cache_misses"`
}

// PriorityScheduler bounds concurrent CPU/DB work while ordering queued traffic
// strictly by priority (Critical -> High -> Low) using an in-memory min-heap.
type PriorityScheduler struct {
	mu       sync.Mutex
	cond     *sync.Cond
	pq       taskHeap
	seq      uint64
	closed   bool
	maxQueue int
	workers  int

	activeWorkers    atomic.Int64
	served           [3]atomic.Uint64
	rejectedFull     atomic.Uint64
	droppedCancelled atomic.Uint64
	cacheHits        atomic.Uint64
	cacheMisses      atomic.Uint64
	wg               sync.WaitGroup
}

func NewPriorityScheduler(workers, maxQueue int) *PriorityScheduler {
	if workers < 1 {
		workers = 4
	}
	if maxQueue < 1 {
		maxQueue = 200
	}
	s := &PriorityScheduler{
		workers:  workers,
		maxQueue: maxQueue,
	}
	s.cond = sync.NewCond(&s.mu)
	heap.Init(&s.pq)

	for i := 0; i < workers; i++ {
		s.wg.Add(1)
		go s.workerLoop()
	}
	return s
}

func (s *PriorityScheduler) workerLoop() {
	defer s.wg.Done()
	for {
		s.mu.Lock()
		for len(s.pq) == 0 && !s.closed {
			s.cond.Wait()
		}
		if s.closed && len(s.pq) == 0 {
			s.mu.Unlock()
			return
		}
		task := heap.Pop(&s.pq).(*queuedTask)
		s.mu.Unlock()

		if task.ctx.Err() != nil {
			s.droppedCancelled.Add(1)
			close(task.done)
			continue
		}

		s.activeWorkers.Add(1)
		task.fn(task.ctx)
		s.activeWorkers.Add(-1)
		if task.priority >= 0 && task.priority <= 2 {
			s.served[task.priority].Add(1)
		}
		close(task.done)
	}
}

// Submit enqueues work at the specified priority and blocks until executed or ctx expires.
func (s *PriorityScheduler) Submit(ctx context.Context, priority int, fn func(context.Context)) error {
	s.mu.Lock()
	if s.closed {
		s.mu.Unlock()
		return ErrQueueClosed
	}
	if len(s.pq) >= s.maxQueue {
		s.mu.Unlock()
		s.rejectedFull.Add(1)
		return ErrQueueFull
	}
	s.seq++
	task := &queuedTask{
		priority: priority,
		seq:      s.seq,
		ctx:      ctx,
		fn:       fn,
		done:     make(chan struct{}),
	}
	heap.Push(&s.pq, task)
	s.cond.Signal()
	s.mu.Unlock()

	select {
	case <-task.done:
		return nil
	case <-ctx.Done():
		// Remove still-queued task eagerly if it has not been popped yet
		s.mu.Lock()
		if task.index >= 0 && task.index < len(s.pq) && s.pq[task.index] == task {
			heap.Remove(&s.pq, task.index)
			s.droppedCancelled.Add(1)
		}
		s.mu.Unlock()
		return ErrRequestTimeout
	}
}

func (s *PriorityScheduler) Close() {
	s.mu.Lock()
	s.closed = true
	s.cond.Broadcast()
	s.mu.Unlock()
	s.wg.Wait()
}

func (s *PriorityScheduler) Stats() SchedulerStats {
	s.mu.Lock()
	qLen := int64(len(s.pq))
	s.mu.Unlock()
	return SchedulerStats{
		MaxWorkers:       s.workers,
		MaxQueue:         s.maxQueue,
		ActiveWorkers:    s.activeWorkers.Load(),
		QueuedCount:      qLen,
		ServedCritical:   s.served[PriorityCritical].Load(),
		ServedHigh:       s.served[PriorityHigh].Load(),
		ServedLow:        s.served[PriorityLow].Load(),
		RejectedFull:     s.rejectedFull.Load(),
		DroppedCancelled: s.droppedCancelled.Load(),
		CacheHits:        s.cacheHits.Load(),
		CacheMisses:      s.cacheMisses.Load(),
	}
}

// cachedPayload stores an immutable HTTP response snapshot in RAM.
type cachedPayload struct {
	status      int
	contentType string
	body        []byte
	expiresAt   time.Time
}

type inflightCall struct {
	done chan struct{}
	res  *cachedPayload
	err  error
}

// RAMCache provides short-TTL in-memory caching + singleflight deduplication
// so bursts on endpoints like /checkout-data hit the database at most once.
type RAMCache struct {
	mu       sync.Mutex
	ttl      time.Duration
	entries  map[string]*cachedPayload
	inflight map[string]*inflightCall
	sched    *PriorityScheduler
}

func NewRAMCache(ttl time.Duration, sched *PriorityScheduler) *RAMCache {
	return &RAMCache{
		ttl:      ttl,
		entries:  make(map[string]*cachedPayload),
		inflight: make(map[string]*inflightCall),
		sched:    sched,
	}
}

func (c *RAMCache) InvalidateAll() {
	c.mu.Lock()
	clear(c.entries)
	c.mu.Unlock()
}

func (c *RAMCache) GetOrLoad(ctx context.Context, key string, loader func(context.Context) (int, string, []byte, error)) (*cachedPayload, bool, error) {
	now := time.Now()
	c.mu.Lock()
	if ent, ok := c.entries[key]; ok && now.Before(ent.expiresAt) {
		c.mu.Unlock()
		if c.sched != nil {
			c.sched.cacheHits.Add(1)
		}
		return ent, true, nil
	}
	if call, ok := c.inflight[key]; ok {
		c.mu.Unlock()
		select {
		case <-call.done:
			if call.err != nil {
				return nil, false, call.err
			}
			if c.sched != nil {
				c.sched.cacheHits.Add(1)
			}
			return call.res, true, nil
		case <-ctx.Done():
			return nil, false, ctx.Err()
		}
	}

	call := &inflightCall{done: make(chan struct{})}
	c.inflight[key] = call
	c.mu.Unlock()

	if c.sched != nil {
		c.sched.cacheMisses.Add(1)
	}

	status, ct, body, err := loader(ctx)
	var entry *cachedPayload
	if err == nil && status == http.StatusOK && len(body) > 0 {
		entry = &cachedPayload{
			status:      status,
			contentType: ct,
			body:        body,
			expiresAt:   time.Now().Add(c.ttl),
		}
	} else if err == nil {
		entry = &cachedPayload{
			status:      status,
			contentType: ct,
			body:        body,
		}
	}

	c.mu.Lock()
	delete(c.inflight, key)
	if entry != nil && !entry.expiresAt.IsZero() {
		c.entries[key] = entry
	}
	c.mu.Unlock()

	call.res = entry
	call.err = err
	close(call.done)
	return entry, false, err
}
