# Dang ky tac vu Windows: tu chay backend production (user + ops) moi khi ban dang nhap Windows.
# Dung trigger AtLogOn cho chinh tai khoan cua ban: trigger AtStartup can quyen admin va chay truoc khi co phien dang nhap.
# Chay:   powershell -ExecutionPolicy Bypass -File tools\register-windows-backend-task.ps1 [-WithTunnel]
# Go bo:  Unregister-ScheduledTask -TaskName FinWeaveProductionBackend -Confirm:$false
param(
  [string]$TaskName = 'FinWeaveProductionBackend',
  [switch]$WithTunnel
)

$ErrorActionPreference = 'Stop'
$RepoRoot = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$ScriptPath = Join-Path $RepoRoot 'tools/start-production-backend.ps1'
$taskArgs = "-NoProfile -ExecutionPolicy Bypass -File `"$ScriptPath`"" + $(if ($WithTunnel) { ' -WithTunnel' } else { '' })

$action = New-ScheduledTaskAction -Execute 'powershell.exe' -Argument $taskArgs -WorkingDirectory $RepoRoot
$trigger = New-ScheduledTaskTrigger -AtLogOn -User $env:USERNAME
$settings = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -ExecutionTimeLimit ([TimeSpan]::Zero)
Register-ScheduledTask -TaskName $TaskName -Action $action -Trigger $trigger -Settings $settings `
  -Description 'Chay backend production FinWeave (user + ops) khi dang nhap Windows' -Force | Out-Null
Write-Host "[FinWeave] Da dang ky tac vu '$TaskName' (chay khi dang nhap)."
