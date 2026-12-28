$ErrorActionPreference = "Stop"
Add-Type -AssemblyName System.Drawing
$root = Split-Path -Parent $PSScriptRoot
$dir = Join-Path $root "public\icons"
New-Item -ItemType Directory -Force -Path $dir | Out-Null

function New-Icon([int]$size, [string]$path) {
  $bmp = New-Object System.Drawing.Bitmap $size, $size
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
  $g.Clear([System.Drawing.Color]::FromArgb(255, 0, 129, 138))
  $brush = New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::FromArgb(255, 244, 252, 253))
  $accent = New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::FromArgb(255, 197, 246, 250))
  $pad = [int]($size * 0.18)
  $h = [int]($size * 0.12)
  $gap = [int]($size * 0.08)
  $y = [int]($size * 0.24)
  $g.FillRectangle($brush, $pad, $y, $size - 2 * $pad, $h)
  $g.FillRectangle($brush, $pad, $y + $h + $gap, $size - 2 * $pad, $h)
  $g.FillRectangle($accent, $pad, $y + 2 * ($h + $gap), [int](($size - 2 * $pad) * 0.62), $h)
  $bmp.Save($path, [System.Drawing.Imaging.ImageFormat]::Png)
  $g.Dispose()
  $bmp.Dispose()
}

New-Icon 192 (Join-Path $dir "icon-192.png")
New-Icon 512 (Join-Path $dir "icon-512.png")
Write-Output "Wrote PWA icons"
