package main

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"os"
	"strings"
)

// D1Client executes direct SQL queries against Cloudflare D1 REST API from Go
// so hot endpoints like /search-products run natively without PHP process overhead.
type D1Client struct {
	accountID string
	dbID      string
	apiToken  string
	http      *http.Client
}

func NewD1ClientFromEnv(client *http.Client) *D1Client {
	return &D1Client{
		accountID: strings.TrimSpace(os.Getenv("CF_ACCOUNT_ID")),
		dbID:      strings.TrimSpace(os.Getenv("CF_D1_DATABASE_ID")),
		apiToken:  strings.TrimSpace(os.Getenv("CF_API_TOKEN")),
		http:      client,
	}
}

func (c *D1Client) Enabled() bool {
	return c != nil && c.accountID != "" && c.dbID != "" && c.apiToken != ""
}

type d1Response struct {
	Success bool `json:"success"`
	Result  []struct {
		Results []map[string]any `json:"results"`
	} `json:"result"`
	Errors []struct {
		Message string `json:"message"`
	} `json:"errors"`
}

func (c *D1Client) Query(ctx context.Context, sql string, params []any) ([]map[string]any, error) {
	if !c.Enabled() {
		return nil, errors.New("D1 credentials not configured")
	}
	if params == nil {
		params = []any{}
	}
	payload, err := json.Marshal(map[string]any{
		"sql":    sql,
		"params": params,
	})
	if err != nil {
		return nil, err
	}

	endpoint := fmt.Sprintf("https://api.cloudflare.com/client/v4/accounts/%s/d1/database/%s/query", c.accountID, c.dbID)
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, endpoint, bytes.NewReader(payload))
	if err != nil {
		return nil, err
	}
	req.Header.Set("Authorization", "Bearer "+c.apiToken)
	req.Header.Set("Content-Type", "application/json")

	resp, err := c.http.Do(req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()

	raw, err := io.ReadAll(io.LimitReader(resp.Body, 8<<20))
	if err != nil {
		return nil, err
	}
	var parsed d1Response
	if err := json.Unmarshal(raw, &parsed); err != nil {
		return nil, err
	}
	if !parsed.Success || len(parsed.Result) == 0 {
		if len(parsed.Errors) > 0 {
			return nil, errors.New(parsed.Errors[0].Message)
		}
		return nil, fmt.Errorf("d1 query failed with HTTP %d", resp.StatusCode)
	}
	return parsed.Result[0].Results, nil
}

func (c *D1Client) SearchProducts(ctx context.Context, q, brandSlug string, limit int) ([]byte, error) {
	q = strings.TrimSpace(q)
	if q == "" {
		return json.Marshal(map[string]any{
			"success":  true,
			"source":   "go_d1_search",
			"query":    "",
			"count":    0,
			"products": []any{},
		})
	}
	if limit < 1 {
		limit = 20
	}
	if limit > 60 {
		limit = 60
	}

	brands, _ := c.Query(ctx, "SELECT id, slug, name FROM brands WHERE is_active = 1 ORDER BY sort_order ASC, created_at ASC", nil)
	brandMap := make(map[string]map[string]any, len(brands))
	var activeBrand map[string]any
	bsLower := strings.ToLower(strings.TrimSpace(brandSlug))
	for _, b := range brands {
		idStr := fmt.Sprint(b["id"])
		if idStr != "" && idStr != "<nil>" {
			brandMap[idStr] = b
		}
		slugStr := strings.ToLower(fmt.Sprint(b["slug"]))
		if bsLower != "" && (slugStr == bsLower || strings.ToLower(idStr) == bsLower) {
			activeBrand = b
		}
	}

	like := "%" + strings.ToLower(q) + "%"
	var rows []map[string]any
	var err error
	if activeBrand != nil {
		rows, err = c.Query(ctx,
			`SELECT * FROM products
			 WHERE is_active = 1 AND brand_id = ?
			   AND (LOWER(name) LIKE ? OR LOWER(sku) LIKE ? OR LOWER(COALESCE(tags,'')) LIKE ? OR LOWER(COALESCE(slug,'')) LIKE ? OR LOWER(COALESCE(description,'')) LIKE ?)
			 ORDER BY is_featured DESC, created_at DESC LIMIT ?`,
			[]any{activeBrand["id"], like, like, like, like, like, limit},
		)
	} else {
		rows, err = c.Query(ctx,
			`SELECT * FROM products
			 WHERE is_active = 1 AND (brand_id IS NULL OR brand_id = '' OR COALESCE(show_on_main, 0) = 1)
			   AND (LOWER(name) LIKE ? OR LOWER(sku) LIKE ? OR LOWER(COALESCE(tags,'')) LIKE ? OR LOWER(COALESCE(slug,'')) LIKE ? OR LOWER(COALESCE(description,'')) LIKE ?)
			 ORDER BY is_featured DESC, created_at DESC LIMIT ?`,
			[]any{like, like, like, like, like, limit},
		)
	}
	if err != nil {
		return nil, err
	}

	if len(rows) > 0 {
		ids := make([]any, 0, len(rows))
		ph := make([]string, 0, len(rows))
		for _, r := range rows {
			idStr := fmt.Sprint(r["id"])
			if idStr != "" && idStr != "<nil>" {
				ids = append(ids, idStr)
				ph = append(ph, "?")
			}
		}
		catMap := make(map[string][]string, len(ids))
		if len(ids) > 0 {
			pcSQL := "SELECT product_id, category_id FROM product_categories WHERE product_id IN (" + strings.Join(ph, ",") + ")"
			if pcRows, pcErr := c.Query(ctx, pcSQL, ids); pcErr == nil {
				for _, pc := range pcRows {
					pid := fmt.Sprint(pc["product_id"])
					cid := fmt.Sprint(pc["category_id"])
					if pid != "" && pid != "<nil>" && cid != "" && cid != "<nil>" {
						catMap[pid] = append(catMap[pid], cid)
					}
				}
			}
		}

		for _, r := range rows {
			pid := fmt.Sprint(r["id"])
			cids := append([]string(nil), catMap[pid]...)
			if cidTop := fmt.Sprint(r["category_id"]); cidTop != "" && cidTop != "<nil>" {
				found := false
				for _, existing := range cids {
					if existing == cidTop {
						found = true
						break
					}
				}
				if !found {
					cids = append(cids, cidTop)
				}
			}
			if cids == nil {
				cids = []string{}
			}
			r["category_ids"] = cids

			if bid := fmt.Sprint(r["brand_id"]); bid != "" && bid != "<nil>" {
				if b, ok := brandMap[bid]; ok {
					r["brand_slug"] = b["slug"]
					r["brand_name"] = b["name"]
				}
			}
		}
	} else {
		rows = []map[string]any{}
	}

	return json.Marshal(map[string]any{
		"success":  true,
		"source":   "go_d1_search",
		"query":    q,
		"count":    len(rows),
		"products": rows,
	})
}
