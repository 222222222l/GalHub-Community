$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing
$inputBytes = New-Object System.IO.MemoryStream
$outputBytes = New-Object System.IO.MemoryStream
$image = $null
try {
    [Console]::OpenStandardInput().CopyTo($inputBytes)
    $inputBytes.Position = 0
    $image = [System.Drawing.Image]::FromStream($inputBytes)
    $image.Save($outputBytes, [System.Drawing.Imaging.ImageFormat]::Png)
    [Console]::OpenStandardOutput().Write($outputBytes.GetBuffer(), 0, [int]$outputBytes.Length)
} finally {
    if ($null -ne $image) { $image.Dispose() }
    $inputBytes.Dispose()
    $outputBytes.Dispose()
}
