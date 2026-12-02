# Registers a Windows Scheduled Task to keep the local FinWeave production backend + named tunnel running.
param(
  [string]$TaskName = 'FinWeaveProductionBackend'
)

$ErrorActionPreference = 'Stop'
$RepoRoot = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$ScriptPath = Join-Path $RepoRoot 'tools/start-production-backend.ps1'

$action = New-ScheduledTaskAction -Execute 'powershell.exe' -Argument "-NoProfile -ExecutionPolicy Bypass -File `"$ScriptPath`" -WithTunnel"
$trigger = New-ScheduledTaskTrigger -AtStartup
Register-ScheduledTask -TaskName $TaskName -Action $action -Trigger $trigger -Description 'Starts FinWeave user/ops backend and Cloudflare named tunnel' -Force | Out-Null
Write-Host "[FinWeave] Registered Scheduled Task '$TaskName'."
