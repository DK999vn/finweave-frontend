param([Parameter(Mandatory=$true)][string]$ImagePath)
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = New-Object System.Text.UTF8Encoding($false)
Add-Type -AssemblyName System.Runtime.WindowsRuntime
$null = [Windows.Storage.StorageFile, Windows.Storage, ContentType=WindowsRuntime]
$null = [Windows.Graphics.Imaging.BitmapDecoder, Windows.Foundation, ContentType=WindowsRuntime]
$null = [Windows.Media.Ocr.OcrEngine, Windows.Foundation, ContentType=WindowsRuntime]
$asTask = [System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object { $_.Name -eq 'AsTask' -and $_.IsGenericMethod -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1' } | Select-Object -First 1
function Await-Result($Operation, $Type) {
    $task = $asTask.MakeGenericMethod($Type).Invoke($null, @($Operation))
    if (-not $task.Wait(8000)) { throw 'OCR_TIMEOUT' }
    return $task.Result
}
$engine = [Windows.Media.Ocr.OcrEngine]::TryCreateFromUserProfileLanguages()
if ($null -eq $engine) { throw 'OCR_UNAVAILABLE' }

function Read-OcrText([string]$Path) {
 $stream = $null; $bitmap = $null
 try {
    $file = Await-Result ([Windows.Storage.StorageFile]::GetFileFromPathAsync($Path)) ([Windows.Storage.StorageFile])
    $stream = Await-Result ($file.OpenAsync([Windows.Storage.FileAccessMode]::Read)) ([Windows.Storage.Streams.IRandomAccessStream])
    $decoder = Await-Result ([Windows.Graphics.Imaging.BitmapDecoder]::CreateAsync($stream)) ([Windows.Graphics.Imaging.BitmapDecoder])
    if ($decoder.PixelWidth -gt 4096 -or $decoder.PixelHeight -gt 4096 -or ([long]$decoder.PixelWidth * $decoder.PixelHeight) -gt 12000000) { throw 'IMAGE_DIMENSIONS' }
    $bitmap = Await-Result ($decoder.GetSoftwareBitmapAsync()) ([Windows.Graphics.Imaging.SoftwareBitmap])
    $result = Await-Result ($engine.RecognizeAsync($bitmap)) ([Windows.Media.Ocr.OcrResult])
    if ($result.Lines.Count -eq 0) { return '' }
    # Group OCR lines into visual horizontal rows by Y coordinate, then sort left-to-right by X.
    # This fixes 2-column banking/e-wallet history layouts (description on left, amount on right).
    $bucketSize = [Math]::Max(8, [int]($bitmap.PixelHeight / 150))
    $items = foreach ($line in $result.Lines) {
        $first = $line.Words | Select-Object -First 1
        if ($null -ne $first) {
            [PSCustomObject]@{ Y = [int]$first.BoundingRect.Y; X = [int]$first.BoundingRect.X; Text = $line.Text }
        }
    }
    $sorted = $items | Sort-Object @{Expression={[int]($_.Y / $bucketSize)}}, X
    $outLines = @(); $curBucket = -999; $curRow = @()
    foreach ($it in $sorted) {
        $b = [int]($it.Y / $bucketSize)
        if ([Math]::Abs($b - $curBucket) -le 1 -and $curRow.Count -gt 0) {
            $curRow += $it.Text
        } else {
            if ($curRow.Count -gt 0) { $outLines += ($curRow -join '   ') }
            $curBucket = $b
            $curRow = @($it.Text)
        }
    }
    if ($curRow.Count -gt 0) { $outLines += ($curRow -join '   ') }
    return ($outLines -join "`n")
 } finally {
    if ($null -ne $bitmap) { $bitmap.Dispose() }
    if ($null -ne $stream) { $stream.Dispose() }
 }
}

$original = Read-OcrText $ImagePath
$processedPath = Join-Path ([IO.Path]::GetTempPath()) ('finweave-contrast-' + [guid]::NewGuid().ToString('N') + '.png')
$redScaledPath = Join-Path ([IO.Path]::GetTempPath()) ('finweave-red-' + [guid]::NewGuid().ToString('N') + '.png')
$source = $null; $processed = $null; $graphics = $null; $attributes = $null
$redBmp = $null; $redG = $null; $redAttr = $null
try {
 Add-Type -AssemblyName System.Drawing
 $source = [Drawing.Bitmap]::new($ImagePath)
 $brightness = 0.0
 for ($x=0; $x -lt 8; $x++) { for ($y=0; $y -lt 8; $y++) { $brightness += $source.GetPixel([int](($x+0.5)*$source.Width/8),[int](($y+0.5)*$source.Height/8)).GetBrightness() } }
 $gain = 1.6; $offset = -0.2
 if ($brightness/64 -lt 0.45) { $gain = -1.6; $offset = 1.2 }
 $matrix = [Drawing.Imaging.ColorMatrix]::new()
 $matrix.Matrix00 = 0.299*$gain; $matrix.Matrix01 = 0.299*$gain; $matrix.Matrix02 = 0.299*$gain
 $matrix.Matrix10 = 0.587*$gain; $matrix.Matrix11 = 0.587*$gain; $matrix.Matrix12 = 0.587*$gain
 $matrix.Matrix20 = 0.114*$gain; $matrix.Matrix21 = 0.114*$gain; $matrix.Matrix22 = 0.114*$gain
 $matrix.Matrix40 = $offset; $matrix.Matrix41 = $offset; $matrix.Matrix42 = $offset
 $cScale = if ($source.Width -gt 900) { [Math]::Min(0.55, 700.0 / $source.Width) } else { 1.0 }
 $cw = [Math]::Max(1, [int]($source.Width * $cScale)); $ch = [Math]::Max(1, [int]($source.Height * $cScale))
 $processed = [Drawing.Bitmap]::new($cw, $ch)
 $graphics = [Drawing.Graphics]::FromImage($processed)
 $graphics.InterpolationMode = [Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
 $attributes = [Drawing.Imaging.ImageAttributes]::new(); $attributes.SetColorMatrix($matrix)
 $rect = [Drawing.Rectangle]::new(0,0,$cw,$ch)
 $graphics.DrawImage($source,$rect,0,0,$source.Width,$source.Height,[Drawing.GraphicsUnit]::Pixel,$attributes)
 $processed.Save($processedPath,[Drawing.Imaging.ImageFormat]::Png)
 $contrast = Read-OcrText $processedPath

 # Pass 3: Red-channel scaled pass (~540px wide) to rescue green incoming text (+2,000,000 VND) on white/light backgrounds
 $rScale = if ($source.Width -gt 700) { [Math]::Min(0.44, 560.0 / $source.Width) } else { 1.0 }
 $rw = [Math]::Max(1, [int]($source.Width * $rScale)); $rh = [Math]::Max(1, [int]($source.Height * $rScale))
 $redMatrix = [Drawing.Imaging.ColorMatrix]::new()
 if ($brightness/64 -lt 0.45) {
  $redMatrix.Matrix00 = -1.2; $redMatrix.Matrix01 = -1.2; $redMatrix.Matrix02 = -1.2
  $redMatrix.Matrix40 = 1.0; $redMatrix.Matrix41 = 1.0; $redMatrix.Matrix42 = 1.0
 } else {
  $redMatrix.Matrix00 = 1.0; $redMatrix.Matrix01 = 1.0; $redMatrix.Matrix02 = 1.0
 }
 $redMatrix.Matrix10 = 0.0; $redMatrix.Matrix11 = 0.0; $redMatrix.Matrix12 = 0.0
 $redMatrix.Matrix20 = 0.0; $redMatrix.Matrix21 = 0.0; $redMatrix.Matrix22 = 0.0
 $redBmp = [Drawing.Bitmap]::new($rw, $rh)
 $redG = [Drawing.Graphics]::FromImage($redBmp)
 $redG.InterpolationMode = [Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
 $redAttr = [Drawing.Imaging.ImageAttributes]::new(); $redAttr.SetColorMatrix($redMatrix)
 $redG.DrawImage($source,[Drawing.Rectangle]::new(0,0,$rw,$rh),0,0,$source.Width,$source.Height,[Drawing.GraphicsUnit]::Pixel,$redAttr)
 $redBmp.Save($redScaledPath,[Drawing.Imaging.ImageFormat]::Png)
 $redScaled = Read-OcrText $redScaledPath

 @{ text=$original; alternatives=@($contrast, $redScaled); language=$engine.RecognizerLanguage.LanguageTag; engine='windows-ocr' } | ConvertTo-Json -Compress
} finally {
 if ($null -ne $attributes) { $attributes.Dispose() }; if ($null -ne $graphics) { $graphics.Dispose() }
 if ($null -ne $processed) { $processed.Dispose() }
 if ($null -ne $redAttr) { $redAttr.Dispose() }; if ($null -ne $redG) { $redG.Dispose() }
 if ($null -ne $redBmp) { $redBmp.Dispose() }
 if ($null -ne $source) { $source.Dispose() }
 if (Test-Path -LiteralPath $processedPath) { Remove-Item -LiteralPath $processedPath }
 if (Test-Path -LiteralPath $redScaledPath) { Remove-Item -LiteralPath $redScaledPath }
}
