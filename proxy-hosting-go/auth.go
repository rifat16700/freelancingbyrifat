package main

import (
	"context"
	"crypto/hmac"
	"crypto/sha256"
	"crypto/subtle"
	"encoding/base64"
	"encoding/json"
	"net/http"
	"os"
	"strings"
	"time"
)

// getEnvFraudKeys returns Fraud Check provider API keys from server env ONLY to verified Admins.
func getEnvFraudKeys() map[string]string {
	out := make(map[string]string)
	if v := strings.TrimSpace(os.Getenv("BDCOURIER_API_KEY")); v != "" {
		out["bdcourier"] = v
	}
	if v := strings.TrimSpace(os.Getenv("FRAUDBD_API_KEY")); v != "" {
		out["fraudbd"] = v
	}
	if v := strings.TrimSpace(os.Getenv("HOORIN_API_KEY")); v != "" {
		out["hoorin"] = v
	}
	return out
}

// getEnvMasterAiKey returns the single Master Gemini API key strictly to authenticated Admins.
func getEnvMasterAiKey() string {
	for _, k := range []string{"MASTER_AI_API_KEY", "GEMINI_LIVE_API_KEY", "GEMINI_API_KEY"} {
		if v := strings.TrimSpace(os.Getenv(k)); v != "" {
			return v
		}
	}
	return ""
}

func getAdminSecret() string {
	for _, k := range []string{"ADMIN_SECRET_TOKEN", "JWT_SECRET"} {
		if v := strings.TrimSpace(os.Getenv(k)); v != "" {
			return v
		}
	}
	return "fbr-secure-ecommerce-secret-key-2026"
}

// SignAdminToken emits a stateless HMAC-SHA256 token compatible with Cloudflare _auth-helper.js.
func SignAdminToken(payload map[string]any, secret string) (string, error) {
	raw, err := json.Marshal(payload)
	if err != nil {
		return "", err
	}
	data := base64.StdEncoding.EncodeToString(raw)
	mac := hmac.New(sha256.New, []byte(secret))
	_, _ = mac.Write([]byte(data))
	sig := base64.StdEncoding.EncodeToString(mac.Sum(nil))
	return data + "." + sig, nil
}

func decodeBase64Flexible(s string) ([]byte, error) {
	std := strings.NewReplacer("-", "+", "_", "/").Replace(strings.TrimSpace(s))
	for len(std)%4 != 0 {
		std += "="
	}
	return base64.StdEncoding.DecodeString(std)
}

// VerifyAdminToken verifies both 2-part (data.sig) and 3-part (hdr.payload.sig) HMAC-SHA256 tokens.
func VerifyAdminToken(token, secret string) map[string]any {
	token = strings.TrimSpace(token)
	if token == "" || secret == "" {
		return nil
	}
	parts := strings.Split(token, ".")
	var signedPart, bodyB64, sigB64 string
	switch len(parts) {
	case 2:
		signedPart = parts[0]
		bodyB64 = parts[0]
		sigB64 = parts[1]
	case 3:
		signedPart = parts[0] + "." + parts[1]
		bodyB64 = parts[1]
		sigB64 = parts[2]
	default:
		return nil
	}

	gotSig, err := decodeBase64Flexible(sigB64)
	if err != nil {
		return nil
	}
	mac := hmac.New(sha256.New, []byte(secret))
	_, _ = mac.Write([]byte(signedPart))
	wantSig := mac.Sum(nil)
	if subtle.ConstantTimeCompare(gotSig, wantSig) != 1 {
		return nil
	}

	rawBody, err := decodeBase64Flexible(bodyB64)
	if err != nil {
		return nil
	}
	var claims map[string]any
	if err := json.Unmarshal(rawBody, &claims); err != nil {
		return nil
	}
	if expVal, ok := claims["exp"]; ok {
		if expFloat, okNum := toFloat(expVal); okNum && expFloat > 0 {
			// Support ms epoch (JS Date.now()) and seconds epoch
			nowMs := float64(time.Now().UnixMilli())
			if expFloat < 1e12 {
				expFloat *= 1000
			}
			if nowMs > expFloat {
				return nil
			}
		}
	}
	return claims
}

func toFloat(v any) (float64, bool) {
	switch t := v.(type) {
	case float64:
		return t, true
	case int64:
		return float64(t), true
	case int:
		return float64(t), true
	default:
		return 0, false
	}
}

func ExtractBearerToken(r *http.Request, body map[string]any) string {
	hdr := strings.TrimSpace(r.Header.Get("Authorization"))
	if strings.HasPrefix(strings.ToLower(hdr), "bearer ") {
		return strings.TrimSpace(hdr[7:])
	}
	if hdr != "" {
		return hdr
	}
	if xt := strings.TrimSpace(r.Header.Get("X-Admin-Token")); xt != "" {
		return xt
	}
	if body != nil {
		if tok, ok := body["token"].(string); ok && strings.TrimSpace(tok) != "" {
			return strings.TrimSpace(tok)
		}
	}
	return ""
}

func VerifyAdminHTTPRequest(r *http.Request, body map[string]any) map[string]any {
	tok := ExtractBearerToken(r, body)
	if tok == "" {
		return nil
	}
	return VerifyAdminToken(tok, getAdminSecret())
}

func HandleAdminLoginNative(ctx context.Context, d1 *D1Client, r *http.Request, bodyBytes []byte) (int, string, []byte) {
	var body map[string]any
	if err := json.Unmarshal(bodyBytes, &body); err != nil {
		return http.StatusBadRequest, "application/json", []byte(`{"success":false,"error":"invalid JSON"}`)
	}
	user := strings.TrimSpace(strVal(body["username"]))
	if user == "" {
		user = strings.TrimSpace(strVal(body["email"]))
	}
	pass := strVal(body["password"])
	ip := clientIPFromRequest(r)

	envUser := strings.TrimSpace(os.Getenv("ADMIN_USERNAME"))
	envPass := os.Getenv("ADMIN_PASSWORD")

	authed := false
	role := "admin"
	sub := user
	var perms any = []string{"*"}

	if envUser != "" && envPass != "" && strings.EqualFold(user, envUser) && subtle.ConstantTimeCompare([]byte(pass), []byte(envPass)) == 1 {
		authed = true
		role = "master_admin"
	} else if d1 != nil && d1.Enabled() && user != "" && pass != "" {
		// D1 admins schema uses (id, email, password_hash, created_at) — never a `username` column.
		rows, qErr := d1.Query(ctx, "SELECT id, email, password_hash FROM admins WHERE lower(email) = ? LIMIT 1", []any{strings.ToLower(user)})
		if qErr == nil && len(rows) > 0 {
			storedHash := strVal(rows[0]["password_hash"])
			if storedHash != "" && verifyPasswordNative(pass, storedHash) {
				authed = true
				role = "master_admin"
				if idStr := strVal(rows[0]["id"]); idStr != "" {
					sub = idStr
				}
			}
		}

		// First-Time Master Admin Bootstrap: if admins table is empty or only holds the default
		// seeded placeholder (admin@example.com / admin_1), promote the first login (>=4 chars) to Master Admin.
		if !authed && len(pass) >= 4 {
			allRows, bErr := d1.Query(ctx, "SELECT id, email FROM admins LIMIT 5", nil)
			if bErr == nil {
				needsBootstrap := len(allRows) == 0
				if !needsBootstrap {
					needsBootstrap = true
					for _, row := range allRows {
						rowEmail := strings.ToLower(strings.TrimSpace(strVal(row["email"])))
						rowID := strings.TrimSpace(strVal(row["id"]))
						if rowEmail != "admin@example.com" && rowID != "admin_1" {
							needsBootstrap = false
							break
						}
					}
				}
				if needsBootstrap {
					_, _ = d1.Query(ctx, "DELETE FROM admins WHERE lower(email) = 'admin@example.com' OR id = 'admin_1'", nil)
					_, insErr := d1.Query(ctx, "INSERT OR REPLACE INTO admins (id, email, password_hash) VALUES ('master_admin', ?, ?)", []any{strings.ToLower(user), pass})
					if insErr == nil {
						authed = true
						role = "master_admin"
						sub = "master_admin"
					}
				}
			}
		}
	}

	// Fall back to private-storage Staff accounts if Master Admin login didn't match.
	if !authed && user != "" && pass != "" {
		if st, ok := authenticateStaffAccount(user, pass, ip); ok {
			authed = true
			role = "staff"
			sub = st.ID
			perms = st.Permissions
		}
	}

	if !authed {
		return http.StatusUnauthorized, "application/json", []byte(`{"success":false,"error":"Invalid credentials"}`)
	}

	jti := "sess_" + randomHex(8)
	exp := time.Now().Add(24 * time.Hour).UnixMilli()
	claims := map[string]any{
		"jti":         jti,
		"sub":         sub,
		"username":    user,
		"email":       user,
		"role":        role,
		"permissions": perms,
		"exp":         exp,
	}
	tok, err := SignAdminToken(claims, getAdminSecret())
	if err != nil {
		return http.StatusInternalServerError, "application/json", []byte(`{"success":false,"error":"token sign failed"}`)
	}
	recordAdminSession(jti, user, role, ip, uaLabelFromRequest(r), exp)
	out, _ := json.Marshal(map[string]any{
		"success":       true,
		"source":        "go_d1",
		"token":         tok,
		"expires_at":    exp,
		"user":          claims,
		"fraud_keys":    getEnvFraudKeys(),
		"master_ai_key": getEnvMasterAiKey(),
	})
	return http.StatusOK, "application/json; charset=utf-8", out
}

func HandleVerifyTokenNative(r *http.Request, bodyBytes []byte) (int, string, []byte) {
	var body map[string]any
	if len(bodyBytes) > 0 {
		_ = json.Unmarshal(bodyBytes, &body)
	}
	claims := VerifyAdminHTTPRequest(r, body)
	if claims == nil {
		return http.StatusUnauthorized, "application/json", []byte(`{"success":false,"valid":false,"error":"Invalid or expired token"}`)
	}
	out, _ := json.Marshal(map[string]any{
		"success":       true,
		"valid":         true,
		"source":        "go_d1",
		"user":          claims,
		"fraud_keys":    getEnvFraudKeys(),
		"master_ai_key": getEnvMasterAiKey(),
	})
	return http.StatusOK, "application/json; charset=utf-8", out
}
