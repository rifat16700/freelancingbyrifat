# ChatGPT Custom Plugin & MCP Package — Store AI Manager

ChatGPT supports **two** ways to connect to this store using encrypted authentication (your `AGENT_API_KEY` is **never** pasted into chat messages).

> **Account Tier Reality:** Custom GPT Actions and Custom MCP Connectors (Developer Mode) require **ChatGPT Plus, Pro, Business, Enterprise, or Edu**. Free ChatGPT accounts cannot attach custom unreviewed APIs or MCP servers. For a 100% free mobile-browser experience, see [`../free-clients/`](../free-clients/).

---

## Method A — Custom GPT Actions (OpenAPI 3.1) *(Best for Mobile App & Web)*
1. Open **ChatGPT → Explore GPTs → Create → Configure → Actions → Create new action**.
2. Click **Import from URL** and enter:
   ```text
   https://<your-store-domain>/api/agent/openapi.json
   ```
3. Under **Authentication**:
   - Type: **API Key**
   - Auth Type: **Bearer**
   - API Key: *(paste your `AGENT_API_KEY` here — stored encrypted by OpenAI)*
   - Click **Save**.
4. Paste the contents of [instructions.md](./instructions.md) into the GPT's **Instructions** box and click **Save / Create**.
5. Now open the same GPT inside the **ChatGPT mobile app or mobile browser** and ask: *"Verify my store connection and show remaining daily quota."*

---

## Method B — Custom MCP Connector / Developer Mode (Streamable HTTP)
1. Go to **ChatGPT → Settings → Apps & Connectors (or Developer Mode / Plugins)** and enable **Developer Mode** (if shown on your plan).
2. Click **+ Add custom MCP server / Create connector**:
   - **Name:** `Store AI Manager`
   - **MCP Server URL:** `https://<your-store-domain>/api/mcp`
   - **Authentication:** If your plan exposes custom Bearer headers, supply `Authorization: Bearer <AGENT_API_KEY>` in the encrypted connector settings — **never inside chat**.
   - *(If your ChatGPT connector UI only accepts OAuth/No-Auth, use **Method A** above because it natively stores a Bearer API Key securely in OpenAI's encrypted vault.)*
3. Note: Some Plus/Pro plans restrict custom MCP connectors to read/fetch unless Developer Mode write actions are enabled; Method A (`openapi.json`) handles both reads and writes cleanly.
