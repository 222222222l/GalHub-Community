param([int]$Port=4310,[string]$DataRoot,[switch]$NoBrowser)
. (Join-Path $PSScriptRoot 'Common.ps1')
$location=Get-ReleaseLocation
if(-not $DataRoot){$DataRoot=$location.Data};$DataRoot=[IO.Path]::GetFullPath($DataRoot)
if($Port -lt 1024 -or $Port -gt 65535){throw '端口应在 1024–65535 之间'}
$existing=Get-OwnedService $DataRoot
if($existing){
    $url='http://127.0.0.1:'+$existing.port+'/'
    Write-Host ('工作室已运行：'+$url)
    if(-not $NoBrowser){Start-Process $url};return
}
if(Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue){
    if($PSBoundParameters.ContainsKey('Port')){throw ('指定端口 '+$Port+' 被其他程序占用，请选择其他端口。')}
    $occupied=@(Get-NetTCPConnection -State Listen | Select-Object -ExpandProperty LocalPort)
    $available=4311..4340 | Where-Object {$_ -notin $occupied} | Select-Object -First 1
    if(-not $available){throw '默认端口范围已占用，请用 Start.cmd -Port 指定其他端口'}
    $Port=$available
}
$version=$location.Version;$node=Join-Path $version 'runtime\node\node.exe';$app=Join-Path $version 'app'
if(-not(Test-Path -LiteralPath $node)){throw '运行时不完整，请重新解压或安装'}
New-Item -ItemType Directory -Path $DataRoot -Force | Out-Null
$env:GAL_STUDIO_DATA_DIR=Join-Path $DataRoot 'data';$env:GAL_STUDIO_AUTH_DIR=Join-Path $DataRoot 'auth';$env:GAL_STUDIO_EXPORT_DIR=Join-Path $DataRoot 'exports';$env:PORT=[string]$Port
$env:GAL_STUDIO_FFMPEG=Join-Path $version 'runtime\ffmpeg\ffmpeg.exe'
$env:GAL_STUDIO_PYTHON=Join-Path $version 'runtime\python\python.exe';$env:GAL_STUDIO_IMAGE_PYTHON=$env:GAL_STUDIO_PYTHON
if(-not $env:GAL_STUDIO_MEDIA_HOME){
    $env:GAL_STUDIO_MEDIA_HOME=Join-Path $DataRoot 'fixed-media'
    if($DataRoot -eq $location.Data -and -not (Test-Path -LiteralPath $env:GAL_STUDIO_MEDIA_HOME) -and (Test-Path -LiteralPath $location.LegacyMedia -PathType Container)){
        $env:GAL_STUDIO_MEDIA_HOME=$location.LegacyMedia
    }
}
$env:PYTHONNOUSERSITE='1';$env:PYTHONHOME=Join-Path $version 'runtime\python'
$env:GAL_WEBGAL_RUNTIME_DIR=Join-Path $version 'app\.runtime\webgal-4.6.6'
$entry=Join-Path $app 'server\index.mjs'
$service=Start-Process -FilePath $node -ArgumentList @('--use-env-proxy',('"'+$entry+'"')) -WorkingDirectory $app -WindowStyle Hidden -RedirectStandardOutput (Join-Path $DataRoot 'service.log') -RedirectStandardError (Join-Path $DataRoot 'service-error.log') -PassThru
$url='http://127.0.0.1:'+$Port+'/'
$ready=$false
for($i=0;$i -lt 100;$i++){
    if($service.HasExited){throw ('启动失败，请查看 '+(Join-Path $DataRoot 'service-error.log'))}
    try{$response=Invoke-WebRequest -UseBasicParsing -Uri ($url+'login') -TimeoutSec 2;if($response.StatusCode -eq 200){$ready=$true;break}}catch{}
    Start-Sleep -Milliseconds 200
}
if(-not $ready){throw ('启动超时，请查看日志：'+$DataRoot)}
@{pid=$service.Id;port=$Port;node=$node;entry=$entry;versionRoot=$version;dataRoot=$DataRoot}|ConvertTo-Json|Set-Content -LiteralPath (Join-Path $DataRoot 'service.json') -Encoding UTF8
Write-Host ('工作室：'+$url);Write-Host ('首次登录请从文件读取 Token：'+(Join-Path $DataRoot 'auth\initial-admin-token.txt'))
if(-not $NoBrowser){Start-Process $url}
