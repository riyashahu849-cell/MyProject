$ErrorActionPreference = "Stop"
$Root = (Resolve-Path (Join-Path $PSScriptRoot "..\..\..\..\..")).Path
Set-Location $Root

if (-not (Test-Path ".lbs-runtime.pid")) {
  Write-Host "No LBS-owned PID file exists. Nothing to stop."
  exit 0
}
$OwnedPid = Get-Content ".lbs-runtime.pid"
& taskkill.exe /PID $OwnedPid /T /F 2>$null | Out-Null
Remove-Item ".lbs-runtime.pid" -ErrorAction SilentlyContinue
Write-Host "Stopped LBS-owned process $OwnedPid."
