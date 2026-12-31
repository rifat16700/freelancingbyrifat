// ai-plugins/local-mcp-bridge/index.mjs
// Zero-dependency stdio-to-HTTP MCP bridge for desktop clients (Claude Desktop, Cursor, Windsurf, Codex).
// Reads STORE_URL and STORE_AGENT_API_KEY strictly from env or a local .env file — NEVER from AI chat.

import { readFileSync, existsSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));

function loadLocalEnvFallback() {
    // Allow storing credentials in a local gitignored .env next to this script.
    const envPath = join(__dirname, '.env');
    if (!existsSync(envPath)) return;
    try {
        const lines = readFileSync(envPath, 'utf8').split(/\r?\n/);
        for (const rawLine of lines) {
            const line = rawLine.trim();
            if (!line || line.startsWith('#')) continue;
            const eq = line.indexOf('=');
            if (eq === -1) continue;
            const key = line.slice(0, eq).trim();
            let val = line.slice(eq + 1).trim();
            if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
                val = val.slice(1, -1);
            }
            if (!process.env[key] && val) process.env[key] = val;
        }
    } catch {
        // Ignore unreadable .env; validation below will report missing credentials cleanly.
    }
}

loadLocalEnvFallback();

const STORE_URL = String(process.env.STORE_URL || '').trim().replace(/\/+$/, '');
const API_KEY = String(process.env.STORE_AGENT_API_KEY || '').trim();
const MCP_ENDPOINT = STORE_URL ? `${STORE_URL}/api/mcp` : '';

function writeJsonRpc(obj) {
    process.stdout.write(`${JSON.stringify(obj)}\n`);
}

function writeRpcError(id, code, message) {
    // Notifications (no id) must not receive a JSON-RPC error response per spec.
    if (id === undefined) return;
    writeJsonRpc({
        jsonrpc: '2.0',
        id: id ?? null,
        error: { code, message },
    });
}

async function handleLine(rawLine) {
    const line = rawLine.trim();
    if (!line) return;

    let req;
    try {
        req = JSON.parse(line);
    } catch {
        writeRpcError(null, -32700, 'Parse error: invalid JSON received on stdin.');
        return;
    }

    const reqId = Object.prototype.hasOwnProperty.call(req, 'id') ? req.id : undefined;

    if (!STORE_URL || !API_KEY) {
        writeRpcError(
            reqId,
            -32001,
            'Missing STORE_URL or STORE_AGENT_API_KEY. Run ai-plugins/setup-env.ps1 (Windows) or setup-env.sh (macOS/Linux), or configure them in your MCP client env.'
        );
        return;
    }

    try {
        const res = await fetch(MCP_ENDPOINT, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${API_KEY}`,
            },
            body: JSON.stringify(req),
        });

        // MCP notifications (e.g. notifications/initialized) return 202 with empty body.
        if (res.status === 202) return;

        const text = await res.text();
        if (!text.trim()) return;

        if (!res.ok) {
            try {
                const parsed = JSON.parse(text);
                if (parsed.jsonrpc === '2.0') {
                    writeJsonRpc(parsed);
                    return;
                }
                writeRpcError(reqId, -32000, `HTTP ${res.status} (${parsed.code || 'ERROR'}): ${parsed.error || text}`);
            } catch {
                writeRpcError(reqId, -32000, `HTTP ${res.status}: ${text.slice(0, 300)}`);
            }
            return;
        }

        // Preserve valid JSON-RPC envelope verbatim on stdout.
        const parsed = JSON.parse(text);
        writeJsonRpc(parsed);
    } catch (err) {
        writeRpcError(reqId, -32002, `Bridge network error reaching ${MCP_ENDPOINT}: ${err?.message || err}`);
    }
}

const rl = createInterface({ input: process.stdin, crlfDelay: Infinity });
rl.on('line', (line) => {
    void handleLine(line);
});

rl.on('close', () => {
    process.exit(0);
});
