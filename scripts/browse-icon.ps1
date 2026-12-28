$ErrorActionPreference = "Stop"

Add-Type -AssemblyName System.Windows.Forms

$owner = New-Object System.Windows.Forms.Form
$owner.TopMost = $true
$owner.ShowInTaskbar = $false

$dialog = New-Object System.Windows.Forms.OpenFileDialog
$dialog.Title = "Select the app icon"
$dialog.Filter = "Images (*.png;*.jpg;*.jpeg;*.gif;*.webp;*.svg;*.ico)|*.png;*.jpg;*.jpeg;*.gif;*.webp;*.svg;*.ico"
$dialog.Multiselect = $false

if ($dialog.ShowDialog($owner) -eq [System.Windows.Forms.DialogResult]::OK) {
  [Console]::Out.Write($dialog.FileName)
}

$owner.Dispose()
