$ErrorActionPreference = "Stop"
$Root = (Resolve-Path (Join-Path $PSScriptRoot "..\..\..\..\..")).Path
Set-Location $Root

$LocalEnv = @{}
if (Test-Path ".env") {
  Get-Content ".env" | Where-Object { $_ -match "^[A-Z_]+=" } | ForEach-Object {
    $Pair = $_ -split "=", 2
    $LocalEnv[$Pair[0]] = $Pair[1]
  }
}

if (Test-Path ".lbs-runtime.pid") {
  $ExistingPid = Get-Content ".lbs-runtime.pid"
  if (Get-Process -Id $ExistingPid -ErrorAction SilentlyContinue) {
    Write-Host "LBS is already running with PID $ExistingPid."
    exit 0
  }
}

$Process = Start-Process -FilePath "npm.cmd" -ArgumentList "run", "dev" -RedirectStandardOutput ".lbs-runtime.log" -RedirectStandardError ".lbs-runtime-error.log" -PassThru
$Process.Id | Set-Content ".lbs-runtime.pid"
$HostValue = if ($LocalEnv.ContainsKey('HOST')) { $LocalEnv['HOST'] } else { '127.0.0.1' }
$FrontendPortValue = if ($LocalEnv.ContainsKey('FRONTEND_PORT')) { $LocalEnv['FRONTEND_PORT'] } else { '5173' }
$ApiPortValue = if ($LocalEnv.ContainsKey('API_PORT')) { $LocalEnv['API_PORT'] } else { '3000' }
$ApiUrl = "http://${HostValue}:${ApiPortValue}/api/health"
$UiUrl = "http://${HostValue}:${FrontendPortValue}"
$ApiReady = $false
$UiReady = $false
for ($Attempt = 0; $Attempt -lt 120; $Attempt += 1) {
  if (-not (Get-Process -Id $Process.Id -ErrorAction SilentlyContinue)) { break }
  try {
    $Health = Invoke-RestMethod -Uri $ApiUrl -TimeoutSec 1
    if ($Health.status -eq "ready") { $ApiReady = $true }
  } catch { }
  try {
    $UiResponse = Invoke-WebRequest -Uri $UiUrl -TimeoutSec 1 -UseBasicParsing
    if ($UiResponse.StatusCode -eq 200) { $UiReady = $true }
  } catch { }
  if ($ApiReady -and $UiReady) { break }
  Start-Sleep -Milliseconds 250
}
if (-not ($ApiReady -and $UiReady)) {
  & taskkill.exe /PID $Process.Id /T /F 2>$null | Out-Null
  Remove-Item ".lbs-runtime.pid" -ErrorAction SilentlyContinue
  throw "The LBS API and UI did not both become ready. Review .lbs-runtime.log and .lbs-runtime-error.log."
}
Write-Host "Started LBS with owned PID $($Process.Id)"
Write-Host "UI: $UiUrl"
Write-Host "API: $ApiUrl"
