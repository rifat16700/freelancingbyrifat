# ai-plugins/setup-env.ps1
# Interactive masked setup for Windows PowerShell.
# Tests your key against GET <STORE_URL>/api/agent/me before saving to User environment variables.
# Keeps your API key completely out of AI chat transcripts and git files.

$ErrorActionPreference = "Stop"

$DefaultStoreUrl = "__DEFAULT_STORE_URL__"
if ($DefaultStoreUrl -eq "__DEFAULT_STORE_URL__") {
    $DefaultStoreUrl = ""
}

Write-Host ""
Write-Host "=== Store AI Agent — Secure Local Setup (Windows) ===" -ForegroundColor Cyan
Write-Host "Your API key will be masked and stored only in your Windows User Environment." -ForegroundColor Gray
Write-Host ""

$promptUrl = if ($DefaultStoreUrl) { "Store URL [$DefaultStoreUrl]" } else { "Store URL (e.g. https://your-store.com)" }
$inputUrl = Read-Host $promptUrl
$storeUrl = if ([string]::IsNullOrWhiteSpace($inputUrl)) { $DefaultStoreUrl } else { $inputUrl.Trim() }
$storeUrl = $storeUrl.TrimEnd("/")

if (-not $storeUrl -or -not ($storeUrl -match "^https?://")) {
    Write-Host "ERROR: Please enter a valid http(s):// store URL." -ForegroundColor Red
    exit 1
}

$secureKey = Read-Host "Paste AGENT_API_KEY (input hidden)" -AsSecureString
$bstr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secureKey)
try {
    $apiKey = [Runtime.InteropServices.Marshal]::PtrToStringAuto($bstr).Trim()
} finally {
    [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($bstr)
}

if (-not $apiKey) {
    Write-Host "ERROR: API key cannot be empty." -ForegroundColor Red
    exit 1
}

Write-Host ""
Write-Host "Testing connection to $storeUrl/api/agent/me ..." -ForegroundColor Yellow

try {
    $res = Invoke-RestMethod -Uri "$storeUrl/api/agent/me" -Method GET -Headers @{
        Authorization = "Bearer $apiKey"
    } -TimeoutSec 15
    if (-not $res.ok) {
        Write-Host "Verification failed: $($res.error)" -ForegroundColor Red
        exit 1
    }
    Write-Host "SUCCESS: Connected to '$($res.store_name)' (Quota: $($res.quota.used)/$($res.quota.limit))" -ForegroundColor Green
} catch {
    Write-Host "ERROR: Connection test failed. Credentials were NOT saved." -ForegroundColor Red
    Write-Host $_.Exception.Message -ForegroundColor DarkRed
    exit 1
}

[Environment]::SetEnvironmentVariable("STORE_URL", $storeUrl, "User")
[Environment]::SetEnvironmentVariable("STORE_AGENT_API_KEY", $apiKey, "User")
$env:STORE_URL = $storeUrl
$env:STORE_AGENT_API_KEY = $apiKey

Write-Host ""
Write-Host "Saved STORE_URL and STORE_AGENT_API_KEY to Windows User Environment!" -ForegroundColor Green
Write-Host "Restart your terminal / Claude / Gemini CLI / Antigravity / Cursor so they pick up the new env vars." -ForegroundColor Cyan
Write-Host ""
