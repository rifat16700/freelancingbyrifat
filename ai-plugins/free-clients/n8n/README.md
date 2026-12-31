# n8n + Telegram Bot — Free Mobile Store Manager

Combine **n8n** (free self-hosted / Docker) with a **Telegram Bot** (`@BotFather`) and a free **Gemini Flash API key** to manage your store straight from Telegram on your phone — **no paid ChatGPT/Claude subscription needed**.

## Workflow Nodes
```text
[Telegram Trigger] → [AI Agent (Gemini Chat Model)] → [Telegram Send Message]
                              │
                              ▼
                     [MCP Client Tool]
```

## Setup Steps (Zero Chat Secrets)
1. Create a bot via Telegram **`@BotFather`** and restrict access to **your own numeric Telegram `chat_id` only** (so nobody else can trigger store actions!).
2. In n8n, add an **AI Agent** node connected to **Google Gemini Chat Model** (free tier key from Google AI Studio).
3. Attach the **MCP Client Tool** node:
   - **Endpoint / SSE or HTTP Streamable URL:** `https://<your-store-domain>/api/mcp`
   - **Authentication:** `Header Auth`
     - **Name:** `Authorization`
     - **Value:** `Bearer <AGENT_API_KEY>` *(stored in n8n's encrypted Credentials vault, never in prompts)*
4. Paste the rules from `ai-plugins/claude-plugin/skills/store-manager/SKILL.md` into the AI Agent's **System Message**.
5. Activate the workflow — now message your private Telegram bot from any phone: *"আজকের পেন্ডিং অর্ডারগুলো দেখাও"* or *"Featured প্রোডাক্টগুলো সর্ট করো"*.
