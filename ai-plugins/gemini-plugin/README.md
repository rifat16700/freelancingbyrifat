# Gemini CLI & Antigravity Plugin — Store AI Manager

Connect Gemini CLI or Antigravity to your store **without ever pasting your API key into chat**.

## 1. Save Credentials Securely (Once)
Run the masked setup script from the repo root:
- **Windows (PowerShell):** `.\ai-plugins\setup-env.ps1`
- **macOS / Linux:** `bash ai-plugins/setup-env.sh`

## 2A. Gemini CLI
Install or reference `ai-plugins/gemini-plugin/gemini-extension.json`. Gemini CLI reads `STORE_URL` and the masked (`sensitive: true`) `STORE_AGENT_API_KEY` from extension settings or your OS environment automatically.

## 2B. Antigravity (`mcp_config.json`)
Add to your MCP config (uses env vars or the local stdio bridge):
```json
{
  "mcpServers": {
    "store-ai-manager": {
      "serverUrl": "${STORE_URL}/api/mcp",
      "headers": {
        "Authorization": "Bearer ${STORE_AGENT_API_KEY}"
      }
    }
  }
}
```
If your desktop client prefers stdio, point `"command": "node"` and `"args": ["/path/to/ai-plugins/local-mcp-bridge/index.mjs"]`.

> **Note for `gemini.google.com` consumer web chat:** Consumer web chat does not currently allow custom `Authorization` headers or private MCP `POST` actions. Use **Gemini CLI / Antigravity** for live automation, or copy the **Smart Draft Prompt** from Admin → AI Agent & MCP (`#/ai-agent`).
