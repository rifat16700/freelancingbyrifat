# Open WebUI — Free Mobile-Browser & PWA Setup

**Open WebUI** (free, open-source) has built-in support for **OpenAPI Tool Servers**, which means it connects directly to your store's existing `/api/agent/openapi.json` — **zero extra bridge needed**, works smoothly in mobile browsers and as an installable PWA.

## Setup Steps (Zero Chat Secrets)
1. Open your Open WebUI instance as Admin (works on mobile or desktop browser).
2. Go to **Admin Panel → Settings → External Tools** (or **Workspace → Tools → OpenAPI** depending on version).
3. Click **+ Add Connection**:
   - **Type:** `OpenAPI`
   - **URL:** `https://<your-store-domain>/api/agent`
   - **OpenAPI Spec Path:** `openapi.json`
   - **Auth:** `Bearer`
   - **Token / Key:** *(paste your `AGENT_API_KEY` here — saved encrypted in Open WebUI server settings, never typed in chat)*
4. Click **Verify Connection** → **Save**.
5. Pair it with any free/BYOK model (e.g., **Gemini Flash free tier**, **Groq**, **OpenRouter free models**, or local **Ollama**).
6. Toggle the **Store AI Agent Gateway** tool ON in any mobile chat and say: *"Verify my store connection and check today's pending orders."*
