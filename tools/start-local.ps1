$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'local-env.ps1')
$winterBackendPath = Join-Path $winterProjectRoot 'backend\bin\winter-letter.exe'
if (-not (Test-Path -LiteralPath $winterBackendPath)) { throw 'Run tools\build.ps1 first.' }
$winterLogDirectory = Join-Path $winterProjectRoot '.logs'
New-Item -ItemType Directory -Path $winterLogDirectory -Force | Out-Null
$winterExistingServer = Get-NetTCPConnection -LocalPort 8080 -State Listen -ErrorAction SilentlyContinue
if ($winterExistingServer) { Write-Output 'Port 8080 already has a listener. No second server started.'; return }
$env:DATA_DIR = Join-Path $winterProjectRoot 'backend\data'
$env:WEB_DIR = Join-Path $winterProjectRoot 'frontend\dist\build\h5'
$env:LISTEN_ADDR = '127.0.0.1:8080'
# The review demo always uses local files, regardless of cloud variables in the parent shell.
$env:APP_ENV = 'development'
$env:MYSQL_DSN = ''
$env:REDIS_ADDR = ''
$env:REDIS_PASSWORD = ''
$winterProcess = Start-Process -FilePath $winterBackendPath -WorkingDirectory (Join-Path $winterProjectRoot 'backend') -WindowStyle Hidden -RedirectStandardOutput (Join-Path $winterLogDirectory 'go.stdout.log') -RedirectStandardError (Join-Path $winterLogDirectory 'go.stderr.log') -PassThru
Set-Content -LiteralPath (Join-Path $winterLogDirectory 'go.pid') -Value $winterProcess.Id
Write-Output 'Winter Letter: http://127.0.0.1:8080'
Write-Output 'Local preview uses file storage. Production uses the MySQL + Redis configuration in deploy/compose.yml.'
