$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
Set-Location $root

if (-not (Test-Path ".env")) {
  Copy-Item ".env.example" ".env"
}

$programData = Join-Path $env:ProgramData "self-hosted-app-manager"
New-Item -ItemType Directory -Force -Path $programData | Out-Null

npm ci
npm run build
powershell -NoProfile -ExecutionPolicy Bypass -File (Join-Path $PSScriptRoot "generate-icons.ps1")

$node = (Get-Command node).Source
$entry = Join-Path $root "dist\index.js"
$taskName = "SelfHostedAppManager"

$action = New-ScheduledTaskAction -Execute $node -Argument "`"$entry`"" -WorkingDirectory $root
$trigger = New-ScheduledTaskTrigger -AtStartup
$settings = New-ScheduledTaskSettingsSet -RestartCount 3 -RestartInterval (New-TimeSpan -Minutes 1) -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries
$principal = New-ScheduledTaskPrincipal -UserId "SYSTEM" -LogonType ServiceAccount -RunLevel Highest

Unregister-ScheduledTask -TaskName $taskName -Confirm:$false -ErrorAction SilentlyContinue
Register-ScheduledTask -TaskName $taskName -Action $action -Trigger $trigger -Settings $settings -Principal $principal | Out-Null
Start-ScheduledTask -TaskName $taskName

Write-Output "Installed boot task '$taskName'."
Write-Output "Set DATA_DIR in .env if you want data outside the repo. Default data folder is $root\data"
Write-Output "If NSSM is installed, you can instead wrap `"$node`" `"$entry`" as a Windows Service."
