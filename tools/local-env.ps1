$winterProjectRoot = Split-Path $PSScriptRoot -Parent
$winterDepsRoot = Join-Path $winterProjectRoot '.deps'
foreach ($winterCacheName in @('gopath', 'gomod', 'gocache', 'npm-cache', 'tmp')) {
    New-Item -ItemType Directory -Path (Join-Path $winterDepsRoot $winterCacheName) -Force | Out-Null
}
$env:GOPATH = Join-Path $winterDepsRoot 'gopath'
$env:GOMODCACHE = Join-Path $winterDepsRoot 'gomod'
$env:GOCACHE = Join-Path $winterDepsRoot 'gocache'
$env:GOTOOLCHAIN = 'local'
$env:GOPROXY = 'https://goproxy.cn,https://proxy.golang.org,direct'
$env:npm_config_cache = Join-Path $winterDepsRoot 'npm-cache'
$env:TEMP = Join-Path $winterDepsRoot 'tmp'
$env:TMP = $env:TEMP
$env:PATH = (Join-Path $winterDepsRoot 'go\bin') + [IO.Path]::PathSeparator + $env:PATH
