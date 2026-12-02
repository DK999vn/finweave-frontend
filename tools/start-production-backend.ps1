# FinWeave Production Backend Launcher (User + Ops profiles + optional Named Cloudflare Tunnel)
# Requires secrets injected via OS environment or a local un-tracked .env file (never committed).
param(
  [switch]$WithTunnel,
  [string]$TunnelName = 'finweave-prod'
)

$ErrorActionPreference = 'Stop'
$RepoRoot = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$BackendDir = Join-Path $RepoRoot 'finweave-backend'

if (-not (Test-Path (Join-Path $BackendDir 'package.json'))) {
  throw "Backend directory not found at $BackendDir"
}

Write-Host '[FinWeave] Starting user backend profile (port 4310) and ops profile (port 4311)...'
$userProc = Start-Process -FilePath 'node' -ArgumentList 'src/runtime/server.ts' -WorkingDirectory $BackendDir -PassThru
$opsEnv = @{ FW_PROFILE = 'ops'; FW_PORT = '4311' }
Write-Host "[FinWeave] User backend PID=$($userProc.Id)"

if ($WithTunnel) {
  $cfg = Join-Path $RepoRoot 'infra/cloudflare/tunnel-config.yml'
  if (-not (Test-Path $cfg)) {
    Write-Warning "Copy infra/cloudflare/tunnel-config.example.yml to infra/cloudflare/tunnel-config.yml first."
  } else {
    Start-Process -FilePath 'cloudflared' -ArgumentList "tunnel --config `"$cfg`" run $TunnelName" -PassThru | Out-Null
    Write-Host "[FinWeave] Started Named Cloudflare Tunnel '$TunnelName'."
  }
}
