param([string]$DataRoot,[switch]$Force)
. (Join-Path $PSScriptRoot 'Common.ps1')
$location=Get-ReleaseLocation;if(-not $DataRoot){$DataRoot=$location.Data};$DataRoot=[IO.Path]::GetFullPath($DataRoot)
$record=Get-OwnedService $DataRoot
if(-not $record){Write-Host '此工作室未运行';return}
if(-not $Force){
    foreach($folder in @('jobs','studio-agent\chats','webgal-builds','game-exports','immersive-requests')){
        $path=Join-Path (Join-Path $DataRoot 'data') $folder
        if(-not(Test-Path -LiteralPath $path)){continue}
        foreach($file in Get-ChildItem -LiteralPath $path -Filter '*.json' -Recurse){
            $task=Get-Content -LiteralPath $file.FullName -Raw -Encoding UTF8|ConvertFrom-Json
            if($task.status -in @('queued','running') -or @($task.turns|Where-Object status -in @('queued','running')).Count){throw '存在未完成任务，请完成或在工作室内取消后再停止。确需中断可使用 Stop.cmd -Force。'}
        }
    }
}
Stop-Process -Id ([int]$record.pid)
Write-Host '工作室已停止，工程和认证数据保留。'
