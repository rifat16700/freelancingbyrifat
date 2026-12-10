package main

import (
	"context"
	"net/http"
	"sync"
	"sync/atomic"
	"testing"
	"time"
)

func TestClassifyPriority(t *testing.T) {
	if got := ClassifyPriority("/save-order"); got != PriorityCritical {
		t.Fatalf("/save-order expected Critical, got %d", got)
	}
	if got := ClassifyPriority("/verify-promo?code=SAVE10"); got != PriorityCritical {
		t.Fatalf("/verify-promo expected Critical, got %d", got)
	}
	if got := ClassifyPriority("/checkout-data"); got != PriorityCritical {
		t.Fatalf("/checkout-data expected Critical, got %d", got)
	}
	if got := ClassifyPriority("/add-product"); got != PriorityHigh {
		t.Fatalf("/add-product expected High, got %d", got)
	}
	if got := ClassifyPriority("/search-products?q=fan"); got != PriorityHigh {
		t.Fatalf("/search-products expected High, got %d", got)
	}
	if got := ClassifyPriority("/track-order?phone=017"); got != PriorityLow {
		t.Fatalf("/track-order expected Low, got %d", got)
	}
}

func TestPrioritySchedulerOrderingAndConcurrency(t *testing.T) {
	sched := NewPriorityScheduler(1, 50)
	defer sched.Close()

	gate := make(chan struct{})
	started := make(chan struct{})
	var mu sync.Mutex
	var order []string
	var maxActive atomic.Int64

	record := func(name string) {
		mu.Lock()
		order = append(order, name)
		mu.Unlock()
	}

	// 1. Occupy the single worker so queued items compete strictly by priority.
	go func() {
		_ = sched.Submit(context.Background(), PriorityLow, func(ctx context.Context) {
			close(started)
			<-gate
		})
	}()
	<-started

	var wg sync.WaitGroup
	enqueue := func(name string, prio int) {
		wg.Add(1)
		go func() {
			defer wg.Done()
			err := sched.Submit(context.Background(), prio, func(ctx context.Context) {
				cur := sched.activeWorkers.Load()
				for {
					prev := maxActive.Load()
					if cur <= prev || maxActive.CompareAndSwap(prev, cur) {
						break
					}
				}
				record(name)
			})
			if err != nil {
				t.Errorf("submit %s failed: %v", name, err)
			}
		}()
	}

	// Enqueue Low (track-order) first, then High (admin), then Critical (save-order & verify-promo)
	enqueue("track-1", PriorityLow)
	time.Sleep(8 * time.Millisecond)
	enqueue("admin-1", PriorityHigh)
	time.Sleep(8 * time.Millisecond)
	enqueue("order-1", PriorityCritical)
	time.Sleep(8 * time.Millisecond)
	enqueue("promo-1", PriorityCritical)
	time.Sleep(12 * time.Millisecond)

	close(gate)
	wg.Wait()

	if maxActive.Load() > 1 {
		t.Fatalf("expected max concurrency 1, got %d", maxActive.Load())
	}

	// Expected order: order-1, promo-1 (Critical FIFO), then admin-1 (High), then track-1 (Low)
	expected := []string{"order-1", "promo-1", "admin-1", "track-1"}
	if len(order) != len(expected) {
		t.Fatalf("expected %d results, got %v", len(expected), order)
	}
	for i := range expected {
		if order[i] != expected[i] {
			t.Fatalf("expected order %v, got %v", expected, order)
		}
	}
}

func TestRAMCacheSingleflight(t *testing.T) {
	sched := NewPriorityScheduler(4, 50)
	defer sched.Close()
	cache := NewRAMCache(5*time.Second, sched)

	var upstreamCalls atomic.Int32
	var wg sync.WaitGroup
	for i := 0; i < 25; i++ {
		wg.Add(1)
		go func() {
			defer wg.Done()
			payload, _, err := cache.GetOrLoad(context.Background(), "/checkout-data", func(ctx context.Context) (int, string, []byte, error) {
				upstreamCalls.Add(1)
				time.Sleep(25 * time.Millisecond)
				return http.StatusOK, "application/json", []byte(`{"success":true}`), nil
			})
			if err != nil || payload == nil || payload.status != http.StatusOK {
				t.Errorf("unexpected cache error: %v", err)
			}
		}()
	}
	wg.Wait()

	if upstreamCalls.Load() != 1 {
		t.Fatalf("expected singleflight to trigger 1 upstream call, got %d", upstreamCalls.Load())
	}
}
