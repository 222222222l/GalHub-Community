param([string]$InstallRoot=(Join-Path $env:LOCALAPPDATA 'Programs\Agentic-Galhub'),[switch]$NoLaunch)
. (Join-Path $PSScriptRoot 'Common.ps1')
$source=[IO.Path]::GetFullPath((Split-Path $PSScriptRoot -Parent))
$InstallRoot=[IO.Path]::GetFullPath($InstallRoot)
$pointerPath=Join-Path $InstallRoot 'current.json'
if(-not(Test-Path -LiteralPath $pointerPath)){throw '请先用完整包安装；自定义安装目录请传入 -InstallRoot'}
$lock=$null
$staging=$null
try{
    $lock=[IO.File]::Open((Join-Path $InstallRoot '.update.lock'),[IO.FileMode]::OpenOrCreate,[IO.FileAccess]::ReadWrite,[IO.FileShare]::None)
    $current=Get-Content -LiteralPath $pointerPath -Raw -Encoding UTF8|ConvertFrom-Json
    $base=Get-ReleaseFilePath $InstallRoot $current.versionPath
    $delta=Get-Content -LiteralPath (Join-Path $source 'update-manifest.json') -Raw -Encoding UTF8|ConvertFrom-Json
    if($delta.schema -ne 1 -or $delta.product -ne 'Agentic-Galhub-update' -or $delta.baseBuildId -notmatch '^[a-f0-9]{64}$' -or $delta.targetBuildId -notmatch '^[a-f0-9]{64}$'){throw '增量清单格式无效'}
    $targetManifest=Join-Path $source 'target-manifest.json'
    if((Get-ReleaseHash $targetManifest) -ne $delta.targetManifestSha256){throw '目标发布清单校验失败'}
    $target=Get-Content -LiteralPath $targetManifest -Raw -Encoding UTF8|ConvertFrom-Json
    if($target.buildId -ne $delta.targetBuildId -or $target.version -ne $delta.targetVersion -or $target.version -notmatch '^[a-zA-Z0-9.-]+$'){throw '目标版本不一致'}
    $baseline=Test-ReleaseManifest $base
    if($baseline.buildId -eq $delta.targetBuildId){Write-Host '当前已是该版本，完整性校验通过。';return}
    if($baseline.buildId -ne $delta.baseBuildId){throw ('此增量包适用于 '+$delta.baseVersion+' 的指定构建。请改用匹配的增量包或新版完整安装包。')}
    $oldFiles=@{};$newFiles=@{};$changes=@{}
    foreach($file in $baseline.files){$oldFiles[$file.path]=$file}
    foreach($file in $target.files){
        $null=Get-ReleaseFilePath $source $file.path
        if($newFiles.ContainsKey($file.path)){throw '目标清单路径重复'}
        $newFiles[$file.path]=$file
    }
    foreach($file in $delta.changed){
        $path=Get-ReleaseFilePath (Join-Path $source 'payload') $file.path
        if($changes.ContainsKey($file.path) -or -not $newFiles.ContainsKey($file.path) -or $newFiles[$file.path].sha256 -ne $file.sha256 -or $newFiles[$file.path].bytes -ne $file.bytes){throw '增量文件清单无效'}
        if(-not(Test-Path -LiteralPath $path -PathType Leaf) -or (Get-Item -LiteralPath $path).Length -ne $file.bytes -or (Get-ReleaseHash $path) -ne $file.sha256){throw ('增量文件校验失败 '+$file.path)}
        $changes[$file.path]=$file
    }
    foreach($file in $target.files){
        if(-not $changes.ContainsKey($file.path) -and (-not $oldFiles.ContainsKey($file.path) -or $oldFiles[$file.path].sha256 -ne $file.sha256)){throw '增量包缺少目标文件'}
    }
    $removed=@{}
    foreach($name in $delta.removed){
        $null=Get-ReleaseFilePath $base $name
        if($removed.ContainsKey($name) -or -not $oldFiles.ContainsKey($name) -or $newFiles.ContainsKey($name)){throw '增量删除清单无效'}
        $removed[$name]=$true
    }
    foreach($file in $baseline.files){if(-not $newFiles.ContainsKey($file.path) -and -not $removed.ContainsKey($file.path)){throw '增量删除清单不完整'}}
    $versionPath='versions\'+$target.version+'-'+$target.buildId.Substring(0,12)
    $destination=Get-ReleaseFilePath $InstallRoot $versionPath
    if(Test-Path -LiteralPath $destination){
        $existing=Test-ReleaseManifest $destination
        if($existing.buildId -ne $target.buildId){throw '已有版本目录与目标不一致'}
    }else{
        $staging=Get-ReleaseFilePath $InstallRoot ('versions\.update-'+[Guid]::NewGuid().ToString('N'))
        New-Item -ItemType Directory -Path $staging -Force|Out-Null
        Write-Host '正在重建并校验新版本…'
        # Copy exactly the target file set. Removed files never enter the new directory.
        foreach($file in $target.files){
            $from=Get-ReleaseFilePath $base $file.path
            if($changes.ContainsKey($file.path)){$from=Get-ReleaseFilePath (Join-Path $source 'payload') $file.path}
            $to=Get-ReleaseFilePath $staging $file.path
            New-Item -ItemType Directory -Path (Split-Path $to -Parent) -Force|Out-Null
            Copy-Item -LiteralPath $from -Destination $to
        }
        Copy-Item -LiteralPath $targetManifest -Destination (Join-Path $staging 'release-manifest.json')
        $null=Test-ReleaseManifest $staging
        Move-Item -LiteralPath $staging -Destination $destination
        $staging=$null
    }
    Copy-Item -LiteralPath (Join-Path $destination 'windows') -Destination $InstallRoot -Recurse -Force
    foreach($name in @('Start.cmd','Stop.cmd','Community-Practice.cmd')){
        $launcher=Join-Path $destination $name
        if(Test-Path -LiteralPath $launcher){Copy-Item -LiteralPath $launcher -Destination (Join-Path $InstallRoot $name) -Force}
    }
    Set-ReleasePointer $InstallRoot @{versionPath=$versionPath;dataRoot=[string]$current.dataRoot;version=$target.version}
    Write-Host ('已更新到 '+$target.version+'。工程与设置继续使用 '+$current.dataRoot)
    Write-Host '若旧工作室仍在运行，请完成任务后执行 Stop.cmd，再执行 Start.cmd 切换到新版。'
}finally{
    if($staging -and (Test-Path -LiteralPath $staging)){
        $resolved=[IO.Path]::GetFullPath($staging)
        $parent=[IO.Path]::GetFullPath((Join-Path $InstallRoot 'versions'))
        if($resolved.StartsWith($parent+'\',[StringComparison]::OrdinalIgnoreCase) -and [IO.Path]::GetFileName($resolved).StartsWith('.update-')){Remove-Item -LiteralPath $resolved -Recurse -Force}
    }
    if($lock){$lock.Dispose()}
}
if(-not $NoLaunch){& (Join-Path $InstallRoot 'windows\Start.ps1')}
