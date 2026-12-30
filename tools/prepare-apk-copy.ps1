# Copies the project to C:\s (short path) for the Android release build.
$ErrorActionPreference = 'Stop'
$src = 'C:\Users\11\.config\freebuff-desktop\local-projects\613897f1-420f-4221-9f96-6b9aaf177517'
$dst = 'C:\s'
if (Test-Path $dst) { Remove-Item -Recurse -Force $dst }
New-Item -ItemType Directory -Path $dst | Out-Null
$exclude = @('release', 'tools', '.git', 'node_modules', 'mobile\android\.gradle', 'mobile\android\.kotlin', 'mobile\android\build', 'mobile\android\app\build', 'mobile\android\app\.cxx', 'mobile\dist')
robocopy $src $dst /E /MT:16 /XD @exclude /NFL /NDL /NJH /NJS /NP | Out-Null
robocopy "$src\node_modules" "$dst\node_modules" /E /MT:16 /NFL /NDL /NJH /NJS /NP | Out-Null
$removed = 0
Get-ChildItem "$dst\node_modules" -Directory -Recurse -Depth 4 -ErrorAction SilentlyContinue |
  Where-Object { ($_.Name -eq 'build' -or $_.Name -eq '.cxx') -and $_.FullName -match '\\android\\' } |
  ForEach-Object { Remove-Item -Recurse -Force $_.FullName -ErrorAction SilentlyContinue; $removed++ }
Write-Output ("COPIED to " + $dst + ", removed native build dirs: " + $removed)
Get-ChildItem $dst | Select-Object -ExpandProperty Name
