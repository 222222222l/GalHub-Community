$ErrorActionPreference='Stop'
[Console]::OutputEncoding=[System.Text.UTF8Encoding]::new($false)
$env:PSModulePath=(Join-Path $PSHOME 'Modules')+';'+$env:PSModulePath
function Get-ReleaseHash([string]$Path){
    $stream=[IO.File]::OpenRead($Path);$algorithm=[Security.Cryptography.SHA256]::Create()
    try{return ([BitConverter]::ToString($algorithm.ComputeHash($stream))).Replace('-','').ToLowerInvariant()}
    finally{$stream.Dispose();$algorithm.Dispose()}
}
function Get-ReleaseFilePath([string]$Root,[string]$Relative){
    $Root=[IO.Path]::GetFullPath($Root)
    if(-not $Relative -or $Relative -match '(^|[/\\])\.\.?([/\\]|$)|:|^[/\\]'){throw '发布清单含非法路径'}
    $path=[IO.Path]::GetFullPath((Join-Path $Root $Relative))
    if(-not $path.StartsWith($Root+[IO.Path]::DirectorySeparatorChar,[StringComparison]::OrdinalIgnoreCase)){throw '发布路径越界'}
    $part=$Root
    foreach($segment in ($Relative -split '[/\\]')){
        $part=Join-Path $part $segment
        if(Test-Path -LiteralPath $part){
            if((Get-Item -LiteralPath $part -Force).Attributes -band [IO.FileAttributes]::ReparsePoint){throw '发布目录不能包含链接'}
        }
    }
    return $path
}
function Set-ReleasePointer([string]$Root,$Value){
    $pointer=Join-Path $Root 'current.json'
    if(Test-Path -LiteralPath $pointer){
        $old=Get-Content -LiteralPath $pointer -Raw -Encoding UTF8 | ConvertFrom-Json
        if($old.dataRoot -eq $Value.dataRoot){
            $legacy=$old.legacyMediaPath
            if(-not $legacy){$legacy=([string]$old.versionPath)+'\app\.runtime\fixed-media'}
            if(Test-Path -LiteralPath (Get-ReleaseFilePath $Root $legacy) -PathType Container){$Value.legacyMediaPath=$legacy}
        }
    }
    $temporary=Join-Path $Root ('current.'+[Guid]::NewGuid().ToString('N')+'.tmp')
    try{
        [IO.File]::WriteAllText($temporary,($Value|ConvertTo-Json),[Text.UTF8Encoding]::new($false))
        if(Test-Path -LiteralPath $pointer){[IO.File]::Replace($temporary,$pointer,[System.Management.Automation.Language.NullString]::Value)}
        else{[IO.File]::Move($temporary,$pointer)}
    }finally{if(Test-Path -LiteralPath $temporary){Remove-Item -LiteralPath $temporary -Force}}
}
function Get-ReleaseLocation {
    $root=Split-Path $PSScriptRoot -Parent
    $pointer=Join-Path $root 'current.json'
    if(Test-Path -LiteralPath $pointer){
        $current=Get-Content -LiteralPath $pointer -Raw -Encoding UTF8 | ConvertFrom-Json
        $version=[IO.Path]::GetFullPath((Join-Path $root $current.versionPath))
        if(-not $version.StartsWith($root+[IO.Path]::DirectorySeparatorChar,[StringComparison]::OrdinalIgnoreCase)){throw '版本路径无效'}
        $legacy=if($current.legacyMediaPath){Get-ReleaseFilePath $root $current.legacyMediaPath}else{Join-Path $version 'app\.runtime\fixed-media'}
        return @{Root=$root;Version=$version;Data=[string]$current.dataRoot;LegacyMedia=$legacy}
    }
    return @{Root=$root;Version=$root;Data=(Join-Path $env:LOCALAPPDATA 'Agentic-Galhub');LegacyMedia=(Join-Path $root 'app\.runtime\fixed-media')}
}
function Test-ReleaseManifest([string]$Root){
    $manifest=Get-Content -LiteralPath (Join-Path $Root 'release-manifest.json') -Raw -Encoding UTF8 | ConvertFrom-Json
    if($manifest.schema -ne 1 -or $manifest.product -ne 'Agentic-Galhub' -or $manifest.developmentBuild -or $manifest.buildId -notmatch '^[a-f0-9]{64}$' -or -not $manifest.files){throw '发布清单格式无效'}
    $seen=@{}
    foreach($file in $manifest.files){
        $path=Get-ReleaseFilePath $Root $file.path
        if($seen.ContainsKey($file.path)){throw '发布清单包含重复路径'}
        $seen[$file.path]=$true
        if(-not(Test-Path -LiteralPath $path -PathType Leaf) -or (Get-Item -LiteralPath $path).Length -ne $file.bytes -or (Get-ReleaseHash $path) -ne $file.sha256){throw ('文件校验失败：'+$file.path)}
    }
    return $manifest
}
function Get-OwnedService([string]$DataRoot){
    $receipt=Join-Path $DataRoot 'service.json'
    if(-not(Test-Path -LiteralPath $receipt)){return $null}
    $record=Get-Content -LiteralPath $receipt -Raw -Encoding UTF8 | ConvertFrom-Json
    $process=Get-CimInstance Win32_Process -Filter ('ProcessId='+[int]$record.pid) -ErrorAction SilentlyContinue
    if(-not $process){return $null}
    $exe=[IO.Path]::GetFullPath([string]$record.node)
    if(-not [string]::Equals([string]$process.ExecutablePath,$exe,[StringComparison]::OrdinalIgnoreCase) -or -not $record.entry -or $process.CommandLine.IndexOf([string]$record.entry,[StringComparison]::OrdinalIgnoreCase) -lt 0){throw '进程身份与工作室回执不符，不操作该进程'}
    return $record
}
