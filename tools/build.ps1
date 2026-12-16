$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'local-env.ps1')
Push-Location (Join-Path $winterProjectRoot 'frontend')
try {
    & npm.cmd test
    if ($LASTEXITCODE -ne 0) { throw 'Frontend checks failed' }
    & npm.cmd run build
    if ($LASTEXITCODE -ne 0) { throw 'H5 build failed' }
    & npm.cmd run build:weixin
    if ($LASTEXITCODE -ne 0) { throw 'WeChat build failed' }
} finally { Pop-Location }
Push-Location (Join-Path $winterProjectRoot 'backend')
try {
    & go test -tags=nomsgpack ./...
    if ($LASTEXITCODE -ne 0) { throw 'Backend checks failed' }
    New-Item -ItemType Directory -Path 'bin' -Force | Out-Null
    & go build -tags=nomsgpack -trimpath '-ldflags=-s -w' -o 'bin\winter-letter.exe' .
    if ($LASTEXITCODE -ne 0) { throw 'Backend build failed' }
} finally { Pop-Location }
Write-Output 'Built H5, WeChat mini program, and the Go application.'
