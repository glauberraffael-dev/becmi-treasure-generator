param(
  [Parameter(Mandatory = $true)][string]$Version
)

# Bump module.json and rebuild the release ZIP. Run from anywhere:
#   powershell -File tools/release.ps1 0.2.0
$root = Split-Path -Parent $PSScriptRoot
$modulePath = Join-Path $root "module.json"
$repo = Split-Path $root -Leaf
$zipPath = Join-Path $root "$repo.zip"

$text = [System.IO.File]::ReadAllText($modulePath)
$text = [regex]::Replace($text, '"version"\s*:\s*"[^"]+"', '"version":  "' + $Version + '"')
$text = [regex]::Replace($text, 'releases/download/v[0-9]+\.[0-9]+\.[0-9]+/' + [regex]::Escape($repo) + '\.zip', 'releases/download/v' + $Version + '/' + $repo + '.zip')
[System.IO.File]::WriteAllText($modulePath, $text, (New-Object System.Text.UTF8Encoding($false)))

if (Test-Path -LiteralPath $zipPath) { Remove-Item -LiteralPath $zipPath -Force }
$items = @("module.json", "scripts", "styles", "templates", "lang", "README.md", "LICENSE") |
  ForEach-Object { Join-Path $root $_ } |
  Where-Object { Test-Path -LiteralPath $_ }
Compress-Archive -LiteralPath $items -DestinationPath $zipPath -CompressionLevel Optimal

Write-Host "Built $zipPath for v$Version"
