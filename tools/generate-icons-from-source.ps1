Add-Type -AssemblyName System.Drawing

$srcPath = Join-Path $PSScriptRoot '..\icons\icon-baru.png'
$outDir = Join-Path $PSScriptRoot '..\icons'

if (-not (Test-Path $srcPath)) { Write-Error "Source tidak ditemukan: $srcPath"; exit 1 }

$src = [System.Drawing.Image]::FromFile($srcPath)
Write-Output "Source: $($src.Width)x$($src.Height)"

function Resize-Image {
    param([System.Drawing.Image]$img, [int]$w, [int]$h)
    $bmp = New-Object System.Drawing.Bitmap $w, $h
    $g = [System.Drawing.Graphics]::FromImage($bmp)
    $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
    $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::HighQuality
    $g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
    $g.CompositingQuality = [System.Drawing.Drawing2D.CompositingQuality]::HighQuality
    $g.DrawImage($img, 0, 0, $w, $h)
    $g.Dispose()
    return $bmp
}

function Save-Png {
    param([System.Drawing.Image]$img, [string]$path)
    $img.Save($path, [System.Drawing.Imaging.ImageFormat]::Png)
    $size = (Get-Item $path).Length
    Write-Output "wrote $path $size bytes"
}

# icon-192.png
$b192 = Resize-Image $src 192 192
Save-Png $b192 (Join-Path $outDir 'icon-192.png')
$b192.Dispose()

# icon-512.png - langsung dari source 512x512
$b512 = Resize-Image $src 512 512
Save-Png $b512 (Join-Path $outDir 'icon-512.png')
$b512.Dispose()

# apple-touch-icon.png 180x180
$b180 = Resize-Image $src 180 180
Save-Png $b180 (Join-Path $outDir 'apple-touch-icon.png')
$b180.Dispose()

# icon-maskable-512.png - source diskala ke 80% (410px) di tengah canvas 512x512
# background #E0E5EC agar aman saat di-crop lingkaran oleh Android
$mask = New-Object System.Drawing.Bitmap 512, 512
$g = [System.Drawing.Graphics]::FromImage($mask)
$g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
$g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::HighQuality
$g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
$g.CompositingQuality = [System.Drawing.Drawing2D.CompositingQuality]::HighQuality
$g.Clear([System.Drawing.Color]::FromArgb(224, 229, 236))
$inner = 410
$offset = [int]((512 - $inner) / 2)
$g.DrawImage($src, $offset, $offset, $inner, $inner)
$g.Dispose()
Save-Png $mask (Join-Path $outDir 'icon-maskable-512.png')
$mask.Dispose()

$src.Dispose()
Write-Output 'Selesai.'
