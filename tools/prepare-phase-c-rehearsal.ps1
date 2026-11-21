# Run from the FinWeave repository with either Windows PowerShell or PowerShell 7.
$ErrorActionPreference = 'Stop'

$previousHost = $env:FW_REHEARSAL_NEON_HOST
$previousUrl = $env:FW_REHEARSAL_PROVISIONER_DATABASE_URL
$connection = $null

try {
    $env:FW_REHEARSAL_NEON_HOST = (Read-Host 'Hostname of the phase-c-rehearsal branch').Trim()
    $connection = Read-Host 'New connection string of the phase-c-rehearsal branch' -AsSecureString
    $env:FW_REHEARSAL_PROVISIONER_DATABASE_URL = [System.Net.NetworkCredential]::new('', $connection).Password

    node (Join-Path $PSScriptRoot 'prepare-phase-c-rehearsal.mjs')
    if ($LASTEXITCODE -ne 0) {
        throw 'Phase C rehearsal failed. Copy only the error code printed above.'
    }
} finally {
    $env:FW_REHEARSAL_NEON_HOST = $previousHost
    $env:FW_REHEARSAL_PROVISIONER_DATABASE_URL = $previousUrl
    if ($null -ne $connection) { $connection.Dispose() }
}
