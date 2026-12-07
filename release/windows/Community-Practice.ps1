. (Join-Path $PSScriptRoot 'Common.ps1')
$version=(Get-ReleaseLocation).Version
& (Join-Path $version 'runtime/node/node.exe') (Join-Path $version 'app/scripts/community-practice.mjs') --open
exit $LASTEXITCODE
