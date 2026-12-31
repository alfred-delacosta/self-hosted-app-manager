$ErrorActionPreference = "Stop"
Add-Type -AssemblyName System.Drawing
$root = Split-Path -Parent $PSScriptRoot
$conceptsDir = Join-Path $root "assets\icon-concepts"

$browser = @(
  "${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe",
  "$env:ProgramFiles\Microsoft\Edge\Application\msedge.exe",
  "$env:ProgramFiles\Google\Chrome\Application\chrome.exe"
) | Where-Object { Test-Path $_ } | Select-Object -First 1
if (-not $browser) { throw "Microsoft Edge or Google Chrome is required to render the SVG sources." }

$work = Join-Path ([System.IO.Path]::GetTempPath()) "sham-icons-$([guid]::NewGuid())"
New-Item -ItemType Directory -Force -Path $work | Out-Null

function Invoke-Render([string]$svgPath, [string]$outPng, [bool]$rounded) {
  $radius = if ($rounded) { "18.75%" } else { "0" }
  $html = Join-Path $work "render.html"
  Set-Content -Path $html -Encoding UTF8 -Value @"
<!doctype html><html><head><style>
html, body { margin: 0; background: transparent; overflow: hidden; }
img { display: block; width: 1024px; height: 1024px; border-radius: $radius; }
</style></head><body><img src="$(([Uri]$svgPath).AbsoluteUri)"></body></html>
"@
  if (Test-Path $outPng) { Remove-Item $outPng }
  $arguments = @(
    "--headless=new", "--disable-gpu", "--hide-scrollbars", "--no-first-run",
    "--user-data-dir=`"$(Join-Path $work 'profile')`"",
    "--default-background-color=00000000", "--window-size=1024,1024",
    "--screenshot=`"$outPng`"", "`"$(([Uri]$html).AbsoluteUri)`""
  )
  Start-Process -FilePath $browser -ArgumentList $arguments -Wait -WindowStyle Hidden
  if (-not (Test-Path $outPng)) { throw "Rendering $svgPath failed." }
}

function Save-Resized([string]$source, [int]$size, [string]$outPng) {
  $src = [System.Drawing.Image]::FromFile($source)
  $bmp = New-Object System.Drawing.Bitmap $size, $size, ([System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.CompositingMode = [System.Drawing.Drawing2D.CompositingMode]::SourceCopy
  $g.CompositingQuality = [System.Drawing.Drawing2D.CompositingQuality]::HighQuality
  $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
  $g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
  $attrs = New-Object System.Drawing.Imaging.ImageAttributes
  $attrs.SetWrapMode([System.Drawing.Drawing2D.WrapMode]::TileFlipXY)
  $g.DrawImage($src, (New-Object System.Drawing.Rectangle 0, 0, $size, $size), 0, 0, $src.Width, $src.Height, [System.Drawing.GraphicsUnit]::Pixel, $attrs)
  $bmp.Save($outPng, [System.Drawing.Imaging.ImageFormat]::Png)
  $attrs.Dispose(); $g.Dispose(); $bmp.Dispose(); $src.Dispose()
}

function Save-Ico([string[]]$pngPaths, [int[]]$sizes, [string]$outIco) {
  $images = $pngPaths | ForEach-Object { , [System.IO.File]::ReadAllBytes($_) }
  $stream = New-Object System.IO.MemoryStream
  $writer = New-Object System.IO.BinaryWriter $stream
  $writer.Write([UInt16]0); $writer.Write([UInt16]1); $writer.Write([UInt16]$images.Count)
  $offset = 6 + 16 * $images.Count
  for ($i = 0; $i -lt $images.Count; $i++) {
    $dim = if ($sizes[$i] -ge 256) { 0 } else { $sizes[$i] }
    $writer.Write([byte]$dim); $writer.Write([byte]$dim); $writer.Write([byte]0); $writer.Write([byte]0)
    $writer.Write([UInt16]1); $writer.Write([UInt16]32)
    $writer.Write([UInt32]$images[$i].Length); $writer.Write([UInt32]$offset)
    $offset += $images[$i].Length
  }
  foreach ($bytes in $images) { $writer.Write($bytes) }
  [System.IO.File]::WriteAllBytes($outIco, $stream.ToArray())
  $writer.Dispose()
}

$concepts = Get-ChildItem -Path $conceptsDir -Directory | Where-Object { Test-Path (Join-Path $_.FullName "icon.svg") }
$previews = @()
foreach ($concept in $concepts) {
  $svg = Join-Path $concept.FullName "icon.svg"
  $maskableSvg = Join-Path $concept.FullName "icon-maskable.svg"
  (Get-Content -Raw $svg).Replace('<g id="art">', '<g id="art" transform="translate(51.2 51.2) scale(0.8)">') |
    Set-Content -Path $maskableSvg -Encoding UTF8 -NoNewline

  $png = Join-Path $concept.FullName "png"
  New-Item -ItemType Directory -Force -Path $png | Out-Null
  $rounded = Join-Path $work "$($concept.Name)-rounded.png"
  $full = Join-Path $work "$($concept.Name)-full.png"
  $maskable = Join-Path $work "$($concept.Name)-maskable.png"
  Invoke-Render $svg $rounded $true
  Invoke-Render $svg $full $false
  Invoke-Render $maskableSvg $maskable $false

  foreach ($size in 16, 32, 48, 64, 128, 192, 256, 512, 1024) {
    Save-Resized $rounded $size (Join-Path $png "icon-$size.png")
  }
  Save-Resized $full 1024 (Join-Path $png "icon-full-1024.png")
  Save-Resized $full 180 (Join-Path $png "apple-touch-icon.png")
  foreach ($size in 192, 512) {
    Save-Resized $maskable $size (Join-Path $png "maskable-$size.png")
  }
  $icoSizes = 16, 32, 48, 256
  Save-Ico ($icoSizes | ForEach-Object { Join-Path $png "icon-$_.png" }) $icoSizes (Join-Path $concept.FullName "favicon.ico")
  $previews += [pscustomobject]@{ Name = $concept.Name; Icon = Join-Path $png "icon-512.png"; Maskable = Join-Path $png "maskable-512.png"; Small = Join-Path $png "icon-32.png" }
  Write-Output "Built $($concept.Name)"
}

$tile = 320
$pad = 40
$labelHeight = 48
$columns = [Math]::Min(3, $previews.Count)
$rows = [Math]::Ceiling($previews.Count / $columns)
$rowHeight = 2 * ($tile + $labelHeight + $pad) + 72
$sheet = New-Object System.Drawing.Bitmap ($pad + $columns * ($tile + $pad)), ($pad + $rows * $rowHeight)
$g = [System.Drawing.Graphics]::FromImage($sheet)
$g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
$g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
$g.TextRenderingHint = [System.Drawing.Text.TextRenderingHint]::AntiAliasGridFit
$g.Clear([System.Drawing.Color]::FromArgb(255, 244, 252, 253))
$font = New-Object System.Drawing.Font "Segoe UI Semibold", 16
$small = New-Object System.Drawing.Font "Segoe UI", 12
$ink = New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::FromArgb(255, 18, 52, 56))
$muted = New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::FromArgb(255, 84, 110, 114))
$circle = New-Object System.Drawing.Drawing2D.GraphicsPath
for ($i = 0; $i -lt $previews.Count; $i++) {
  $p = $previews[$i]
  $col = $i % $columns
  $row = [Math]::Floor($i / $columns)
  $x = $pad + $col * ($tile + $pad)
  $top = $pad + $row * $rowHeight
  $g.DrawString($p.Name, $font, $ink, $x, $top - 28)
  $icon = [System.Drawing.Image]::FromFile($p.Icon)
  $g.DrawImage($icon, $x, $top + 12, $tile, $tile)
  $icon.Dispose()

  $y = $top + 12 + $tile + $labelHeight
  $g.DrawString("Maskable (circle crop)", $small, $muted, $x, $y - 30)
  $circle.Reset()
  $circle.AddEllipse($x, $y, $tile, $tile)
  $g.SetClip($circle)
  $mask = [System.Drawing.Image]::FromFile($p.Maskable)
  $g.DrawImage($mask, $x, $y, $tile, $tile)
  $mask.Dispose()
  $g.ResetClip()

  $fav = [System.Drawing.Image]::FromFile($p.Small)
  $g.DrawString("32px", $small, $muted, $x, $y + $tile + 22)
  $g.DrawImageUnscaled($fav, $x + 48, $y + $tile + 18)
  $fav.Dispose()
}
$sheet.Save((Join-Path $conceptsDir "preview.png"), [System.Drawing.Imaging.ImageFormat]::Png)
$circle.Dispose(); $g.Dispose(); $sheet.Dispose()
Remove-Item -Recurse -Force $work -ErrorAction SilentlyContinue
Write-Output "Wrote $(Join-Path $conceptsDir 'preview.png')"
