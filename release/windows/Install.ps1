param([string]$InstallRoot=(Join-Path $env:LOCALAPPDATA 'Programs\Agentic-Galhub'),[string]$DataRoot=(Join-Path $env:LOCALAPPDATA 'Agentic-Galhub'),[switch]$NoLaunch,[switch]$NoShortcut)
. (Join-Path $PSScriptRoot 'Common.ps1')
if(-not [Environment]::Is64BitOperatingSystem){throw '此发行包需要 Windows x64'}
$source=[IO.Path]::GetFullPath((Split-Path $PSScriptRoot -Parent))
$InstallRoot=[IO.Path]::GetFullPath($InstallRoot)
if(-not $PSBoundParameters.ContainsKey('DataRoot') -and (Test-Path -LiteralPath (Join-Path $InstallRoot 'current.json'))){
    $current=Get-Content -LiteralPath (Join-Path $InstallRoot 'current.json') -Raw -Encoding UTF8|ConvertFrom-Json
    $DataRoot=[string]$current.dataRoot
}
$DataRoot=[IO.Path]::GetFullPath($DataRoot)
if($InstallRoot -eq $source -or $InstallRoot.StartsWith($source+'\',[StringComparison]::OrdinalIgnoreCase)){throw '安装目录必须位于解压目录之外；免安装运行请使用 Start.cmd'}
if($DataRoot -eq $InstallRoot -or $DataRoot.StartsWith($InstallRoot+'\',[StringComparison]::OrdinalIgnoreCase)){throw '用户数据目录必须位于程序安装目录之外'}
New-Item -ItemType Directory -Path $InstallRoot -Force|Out-Null
$lock=[IO.File]::Open((Join-Path $InstallRoot '.update.lock'),[IO.FileMode]::OpenOrCreate,[IO.FileAccess]::ReadWrite,[IO.FileShare]::None)
try{
Write-Host '正在核对发布文件…'
$manifest=Test-ReleaseManifest $source
$versionPath='versions\'+$manifest.version+'-'+$manifest.buildId.Substring(0,12)
$destination=[IO.Path]::GetFullPath((Join-Path $InstallRoot $versionPath))
if(-not $destination.StartsWith($InstallRoot+'\',[StringComparison]::OrdinalIgnoreCase)){throw '安装路径无效'}
if(Test-Path -LiteralPath (Join-Path $destination 'release-manifest.json')){$null=Test-ReleaseManifest $destination}
else{
    New-Item -ItemType Directory -Path $destination -Force | Out-Null
    foreach($entry in @('app','runtime','licenses','docs','windows','Start.cmd','Stop.cmd','Community-Practice.cmd','Install.cmd','README.txt','release-manifest.json')){Copy-Item -LiteralPath (Join-Path $source $entry) -Destination $destination -Recurse -Force}
}
$null=Test-ReleaseManifest $destination
New-Item -ItemType Directory -Path $DataRoot -Force | Out-Null
Copy-Item -LiteralPath (Join-Path $source 'windows') -Destination $InstallRoot -Recurse -Force
foreach($name in @('Start.cmd','Stop.cmd','Community-Practice.cmd')){Copy-Item -LiteralPath (Join-Path $source $name) -Destination (Join-Path $InstallRoot $name) -Force}
Set-ReleasePointer $InstallRoot @{versionPath=$versionPath;dataRoot=$DataRoot;version=$manifest.version}
if(-not $NoShortcut){
    try{
        $shell=New-Object -ComObject WScript.Shell
        $shortcut=$shell.CreateShortcut((Join-Path ([Environment]::GetFolderPath('Desktop')) 'Agentic-Galhub.lnk'))
        $shortcut.TargetPath=Join-Path $InstallRoot 'Start.cmd';$shortcut.WorkingDirectory=$InstallRoot;$shortcut.Description='Agentic-Galhub 创作工作室';$shortcut.Save()
    }catch{Write-Warning '桌面快捷方式未创建；可从安装目录的 Start.cmd 启动。'}
}
Write-Host ('安装完成：'+$InstallRoot);Write-Host ('用户数据：'+$DataRoot)
Write-Host '工程和认证保存在独立数据目录。升级不会覆盖；运行中的旧版本需完成任务后停止并重新启动。'
}finally{$lock.Dispose()}
if(-not $NoLaunch){& (Join-Path $InstallRoot 'windows\Start.ps1')}
