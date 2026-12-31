$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
$source = Join-Path $root "assets\icon-concepts\concept-2-robot"
$icons = Join-Path $root "public\icons"
New-Item -ItemType Directory -Force -Path $icons | Out-Null

Copy-Item (Join-Path $source "icon.svg") (Join-Path $icons "icon.svg") -Force
Copy-Item (Join-Path $source "favicon.ico") (Join-Path $icons "favicon.ico") -Force
Copy-Item (Join-Path $source "favicon.ico") (Join-Path $root "public\favicon.ico") -Force
foreach ($name in "icon-192.png", "icon-512.png", "maskable-192.png", "maskable-512.png", "apple-touch-icon.png") {
  Copy-Item (Join-Path $source "png\$name") (Join-Path $icons $name) -Force
}

Write-Output "Installed the robot app icon"
