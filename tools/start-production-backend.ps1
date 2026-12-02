# Khoi dong backend production (FW_MODE=production) cua FinWeave tren may nay: profile user (cong 4310) va ops (cong 4311).
# Bi mat lay tu file .env KHONG commit va file secret cua tung profile; script khong in gia tri bi mat nao.
#
# Chay ca hai profile:   powershell -ExecutionPolicy Bypass -File tools\start-production-backend.ps1
# Chi mot profile:       powershell -ExecutionPolicy Bypass -File tools\start-production-backend.ps1 -Profiles user
# Kem named tunnel:      ... -WithTunnel   (can infra/cloudflare/tunnel-config.yml, xem tunnel-config.example.yml)
param(
  [ValidateSet('user', 'ops')][string[]]$Profiles = @('user', 'ops'),
  # Mac dinh: .env o thu muc goc repo; neu khong co thi dung ..\finweave\.env (thu muc goc cua du an tren may chu).
  [string]$EnvFile = '',
  # Thu muc chua user.json / ops.json (cau hinh bi mat cua tung profile).
  [string]$SecretDir = '',
  # Chi bat khi ban web da build kem VITE_TURNSTILE_SITE_KEY; neu khong, dang ky va Sandbox se bi chan.
  [switch]$WithTurnstile,
  [switch]$WithTunnel,
  [string]$TunnelName = 'finweave-prod'
)

$ErrorActionPreference = 'Stop'
$RepoRoot = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$BackendDir = Join-Path $RepoRoot 'finweave-backend'
$Sibling = Join-Path (Split-Path -Parent $RepoRoot) 'finweave'
if (-not $EnvFile) { $EnvFile = @((Join-Path $RepoRoot '.env'), (Join-Path $Sibling '.env')) | Where-Object { Test-Path -LiteralPath $_ } | Select-Object -First 1 }
if (-not $SecretDir) { $SecretDir = @((Join-Path $RepoRoot '.local\phase-c-production'), (Join-Path $Sibling '.local\phase-c-production')) | Where-Object { Test-Path -LiteralPath $_ } | Select-Object -First 1 }
if (-not $EnvFile) { throw 'Khong tim thay file .env (o goc repo hoac ..\finweave\.env). Truyen -EnvFile.' }
if (-not $SecretDir) { throw 'Khong tim thay thu muc secret phase-c-production. Truyen -SecretDir.' }

# Chi nap bien backend chap nhan (config.ts tu choi bien FW_* la).
$allowed = @(
  'FW_CORS_ORIGIN', 'FW_BANK_WEBHOOK_SECRET', 'FW_DATA_ENCRYPTION_KEY', 'FW_ENABLE_DEMO_SANDBOX',
  'FW_VIETQR_BANK_BIN', 'FW_VIETQR_ACCOUNT_NO', 'FW_EDGE_SHARED_SECRET', 'FW_EDGE_SHARED_SECRET_PREVIOUS',
  'GEMINI_API_KEY', 'GROQ_API_KEY', 'GROQ_CHAT_MODEL', 'TAVILY_API_KEY',
  'GMAIL_USER', 'GMAIL_APP_PASSWORD', 'MAIL_PROVIDER', 'MAIL_WEBHOOK_URL', 'MAIL_WEBHOOK_SECRET', 'MAIL_PUBLIC_ORIGIN', 'RESEND_API_KEY', 'RESEND_FROM_EMAIL', 'CRON_SECRET'
)
if ($WithTurnstile) { $allowed += 'FW_TURNSTILE_SECRET' }
$loaded = @()
Get-Content -LiteralPath $EnvFile -Encoding UTF8 | ForEach-Object {
  if ($_ -match '^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$' -and $allowed -contains $matches[1]) {
    $value = $matches[2].Trim().Trim('"').Trim("'")
    if ($value) { Set-Item "env:$($matches[1])" $value; $loaded += $matches[1] }
  }
}
Write-Host "[FinWeave] Da nap tu .env: $($loaded -join ', ')" -ForegroundColor Cyan

$LogDir = Join-Path $RepoRoot '.local\backend-logs'
New-Item -ItemType Directory -Force -Path $LogDir | Out-Null
$env:FW_MODE = 'production'
foreach ($p in $Profiles) {
  $secret = Join-Path $SecretDir "$p.json"
  if (-not (Test-Path -LiteralPath $secret)) { throw "Thieu file secret cho profile ${p}: $secret" }
  $env:FW_PROFILE = $p
  $env:FW_SECRET_FILE = $secret
  # Tien trinh con ke thua bien moi truong tai thoi diem khoi dong.
  $proc = Start-Process -FilePath 'node' -ArgumentList 'src/runtime/main.ts' -WorkingDirectory $BackendDir -PassThru -WindowStyle Hidden `
    -RedirectStandardOutput (Join-Path $LogDir "$p.out.log") -RedirectStandardError (Join-Path $LogDir "$p.err.log")
  Write-Host "[FinWeave] Profile $p da chay, PID=$($proc.Id). Log: $LogDir\$p.*.log"
}

# Cho /health tra 200 de bao loi som thay vi im lang.
$ports = @{ user = 4310; ops = 4311 }
foreach ($p in $Profiles) {
  $ok = $false
  for ($i = 0; $i -lt 30 -and -not $ok; $i++) {
    Start-Sleep -Seconds 2
    try { $ok = (Invoke-WebRequest -UseBasicParsing -TimeoutSec 3 "http://127.0.0.1:$($ports[$p])/health").StatusCode -eq 200 } catch { }
  }
  if ($ok) { Write-Host "[FinWeave] $p /health OK" -ForegroundColor Green }
  else {
    Write-Warning "$p chua san sang sau 60 giay. Log: $LogDir\$p.err.log"
    # Backend chi ghi ma loi (safeCode/cause), khong ghi chuoi ket noi hay khoa, nen in ra man hinh duoc.
    $errLog = Join-Path $LogDir "$p.err.log"
    if (Test-Path -LiteralPath $errLog) { Get-Content -LiteralPath $errLog -Tail 3 | ForEach-Object { Write-Host "  $_" -ForegroundColor Yellow } }
  }
}

if ($WithTunnel) {
  $cfg = Join-Path $RepoRoot 'infra/cloudflare/tunnel-config.yml'
  if (-not (Test-Path $cfg)) {
    Write-Warning 'Chua co infra/cloudflare/tunnel-config.yml (chep tu tunnel-config.example.yml).'
  } else {
    Start-Process -FilePath 'cloudflared' -ArgumentList "tunnel --config `"$cfg`" run $TunnelName" -WindowStyle Hidden `
      -RedirectStandardOutput (Join-Path $LogDir 'tunnel.out.log') -RedirectStandardError (Join-Path $LogDir 'tunnel.err.log') | Out-Null
    Write-Host "[FinWeave] Da chay named tunnel '$TunnelName'."
  }
}
