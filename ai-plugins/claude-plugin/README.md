# Claude Plugin — Store AI Manager

Connect Claude to your store **without ever pasting your API key into chat**.

## 1. Save Credentials Securely (Once)
Run the masked setup script from the repo root:
- **Windows (PowerShell):** `.\ai-plugins\setup-env.ps1`
- **macOS / Linux:** `bash ai-plugins/setup-env.sh`

This tests your key against `GET <STORE_URL>/api/agent/me` and stores `STORE_URL` & `STORE_AGENT_API_KEY` in your OS user environment (`chmod 600 ~/.store-agent.env` on macOS/Linux).

## 2A. Claude Code (HTTP MCP Plugin)
Use this folder as a plugin/workspace MCP config — `.mcp.json` reads `${STORE_URL}` and `${STORE_AGENT_API_KEY}` from your OS environment automatically.

## 2B. Claude Desktop (Local Stdio Bridge)
Add this to `claude_desktop_config.json` (replace `/path/to/ai-plugins/local-mcp-bridge/index.mjs`):
```json
{
  "mcpServers": {
    "store-ai-manager": {
      "command": "node",
      "args": ["/path/to/ai-plugins/local-mcp-bridge/index.mjs"],
      "env": {
        "STORE_URL": "https://your-store.com",
        "STORE_AGENT_API_KEY": "PASTE_KEY_HERE_ONLY_IN_LOCAL_CONFIG"
      }
    }
  }
}
```
*(Or omit `env` if you already ran `setup-env.ps1` / `setup-env.sh`.)*

## 2C. claude.ai Web Remote Connectors
Add your Remote MCP URL `https://your-store.com/api/mcp` under **Settings → Connectors** and configure the `Authorization: Bearer <AGENT_API_KEY>` header in the connector auth settings — never in chat messages.
