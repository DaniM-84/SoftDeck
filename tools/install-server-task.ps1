# Registers the SoftDeck relay server as a Windows scheduled task so it starts
# automatically. By default it starts when the current user logs on (no admin
# rights needed). Run from an elevated PowerShell with -AsSystem to start at
# boot as SYSTEM instead.
# Remove it with:
#   Unregister-ScheduledTask -TaskName 'SoftDeck Relay' -Confirm:$false
param([switch]$AsSystem)
$ErrorActionPreference = 'Stop'
$projectRoot = Split-Path -Parent $PSScriptRoot
$serverDir = Join-Path $projectRoot 'server'
$cmdPath = Join-Path $serverDir 'start-relay.cmd'
if (-not (Test-Path $cmdPath)) { throw "Not found: $cmdPath" }

$action = New-ScheduledTaskAction -Execute 'cmd.exe' -Argument ('/c "' + $cmdPath + '"') -WorkingDirectory $serverDir
$settings = New-ScheduledTaskSettingsSet `
  -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -StartWhenAvailable `
  -ExecutionTimeLimit ([TimeSpan]::Zero) `
  -RestartCount 3 -RestartInterval (New-TimeSpan -Minutes 1)

if ($AsSystem) {
  $trigger = New-ScheduledTaskTrigger -AtStartup
  $principal = New-ScheduledTaskPrincipal -UserId 'SYSTEM' -LogonType ServiceAccount -RunLevel Highest
} else {
  $trigger = New-ScheduledTaskTrigger -AtLogOn -User $env:USERNAME
  $principal = New-ScheduledTaskPrincipal -UserId $env:USERNAME -LogonType Interactive -RunLevel Limited
}

Register-ScheduledTask -TaskName 'SoftDeck Relay' `
  -Action $action -Trigger $trigger -Principal $principal -Settings $settings `
  -Description 'SoftDeck relay server (Node + PostgreSQL) on http://127.0.0.1:4780' -Force | Out-Null

Start-ScheduledTask -TaskName 'SoftDeck Relay'
Write-Output 'Task "SoftDeck Relay" installed and started.'
