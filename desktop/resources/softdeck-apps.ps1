param(
  [ValidateSet('list', 'icon')][string]$Mode = 'list',
  [string]$Value = ''
)
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8

# SoftDeck helper: lists installed Windows programs from the Start Menu
# and extracts program icons as PNG data URLs.

Add-Type -AssemblyName System.Drawing

function Get-IconDataUrl([string]$target) {
  try {
    if (-not $target -or -not (Test-Path -LiteralPath $target)) { return '' }
    $icon = [System.Drawing.Icon]::ExtractAssociatedIcon($target)
    if ($icon -eq $null) { return '' }
    $source = $icon.ToBitmap()
    $bitmap = New-Object System.Drawing.Bitmap 64, 64
    $graphics = [System.Drawing.Graphics]::FromImage($bitmap)
    $graphics.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
    $graphics.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::HighQuality
    $graphics.Clear([System.Drawing.Color]::Transparent)
    $graphics.DrawImage($source, 0, 0, 64, 64)
    $stream = New-Object System.IO.MemoryStream
    $bitmap.Save($stream, [System.Drawing.Imaging.ImageFormat]::Png)
    $result = 'data:image/png;base64,' + [Convert]::ToBase64String($stream.ToArray())
    $graphics.Dispose()
    $bitmap.Dispose()
    $source.Dispose()
    $icon.Dispose()
    return $result
  } catch {
    return ''
  }
}

if ($Mode -eq 'icon') {
  try {
    $target = $Value
    if ([System.IO.Path]::GetExtension($target).ToLowerInvariant() -eq '.lnk') {
      $shell = New-Object -ComObject WScript.Shell
      $shortcut = $shell.CreateShortcut($target)
      if ($shortcut.TargetPath) { $target = $shortcut.TargetPath }
    }
    Write-Output (Get-IconDataUrl $target)
  } catch {
    Write-Output ''
  }
  exit 0
}

$shell = New-Object -ComObject WScript.Shell
$seen = @{}
$items = @()
$roots = @([Environment]::GetFolderPath('StartMenu'), [Environment]::GetFolderPath('CommonStartMenu'))
foreach ($root in $roots) {
  if (-not $root) { continue }
  $programs = Join-Path $root 'Programs'
  if (-not (Test-Path -LiteralPath $programs)) { continue }
  Get-ChildItem -LiteralPath $programs -Filter *.lnk -Recurse -ErrorAction SilentlyContinue | ForEach-Object {
    try {
      $shortcut = $shell.CreateShortcut($_.FullName)
      $target = $shortcut.TargetPath
      if (-not $target) { return }
      $ext = [System.IO.Path]::GetExtension($target).ToLowerInvariant()
      if ($ext -ne '.exe') { return }
      if (-not (Test-Path -LiteralPath $target)) { return }
      $key = $target.ToLowerInvariant()
      if ($seen.ContainsKey($key)) { return }
      $seen[$key] = $true
      $name = $_.BaseName
      if (-not $name) { $name = [System.IO.Path]::GetFileNameWithoutExtension($target) }
      $items += [pscustomobject]@{
        name = $name
        path = $target
        args = [string]$shortcut.Arguments
        icon = (Get-IconDataUrl $target)
      }
    } catch {
    }
  }
}

$ordered = @($items | Sort-Object -Property @{ Expression = { $_.name.ToLowerInvariant() } })
ConvertTo-Json -InputObject $ordered -Compress -Depth 3
