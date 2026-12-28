$ErrorActionPreference = "Stop"
$taskName = "SelfHostedAppManager"
Stop-ScheduledTask -TaskName $taskName -ErrorAction SilentlyContinue
Unregister-ScheduledTask -TaskName $taskName -Confirm:$false -ErrorAction SilentlyContinue
Write-Output "Removed boot task '$taskName'."
