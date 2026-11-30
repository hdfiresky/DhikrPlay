Add-Type -AssemblyName System.Drawing

$assets = '\\wsl.localhost\Ubuntu\home\test\DhikrPlay\assets'
$ink = [System.Drawing.ColorTranslator]::FromHtml('#0D0D0D')
$paper = [System.Drawing.ColorTranslator]::FromHtml('#F7F7F5')

function Draw-Mark {
    param(
        [int]$Size,
        [string]$Out,
        [bool]$WithBackground,
        [double]$Scale = 1.0
    )

    $bmp = New-Object System.Drawing.Bitmap($Size, $Size, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
    $g = [System.Drawing.Graphics]::FromImage($bmp)
    $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
    $g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
    if ($WithBackground) { $g.Clear($paper) } else { $g.Clear([System.Drawing.Color]::Transparent) }

    $cx = $Size / 2.0
    $cy = $Size / 2.0
    $r = ($Size * 0.293) * $Scale
    $stroke = ($Size * 0.070) * $Scale

    $pen = New-Object System.Drawing.Pen($ink, [single]$stroke)
    $pen.StartCap = [System.Drawing.Drawing2D.LineCap]::Flat
    $pen.EndCap = [System.Drawing.Drawing2D.LineCap]::Flat
    $rect = New-Object System.Drawing.RectangleF(
        [single]($cx - $r), [single]($cy - $r), [single](2 * $r), [single](2 * $r))
    # Gap centred on the top (250..290 degrees), arc drawn clockwise.
    $g.DrawArc($pen, $rect, [single]292, [single]316)

    $theta = 248 * [Math]::PI / 180
    $px = $cx + $r * [Math]::Cos($theta)
    $py = $cy + $r * [Math]::Sin($theta)
    $tx = -[Math]::Sin($theta)
    $ty = [Math]::Cos($theta)
    $nx = [Math]::Cos($theta)
    $ny = [Math]::Sin($theta)
    $len = $stroke * 1.45
    $half = $stroke * 0.95

    $tip = New-Object System.Drawing.PointF([single]($px + $tx * $len), [single]($py + $ty * $len))
    $left = New-Object System.Drawing.PointF(
        [single]($px - $tx * $stroke * 0.55 + $nx * $half),
        [single]($py - $ty * $stroke * 0.55 + $ny * $half))
    $right = New-Object System.Drawing.PointF(
        [single]($px - $tx * $stroke * 0.55 - $nx * $half),
        [single]($py - $ty * $stroke * 0.55 - $ny * $half))
    $brush = New-Object System.Drawing.SolidBrush($ink)
    $g.FillPolygon($brush, @($tip, $left, $right))

    $dot = ($Size * 0.062) * $Scale
    $g.FillEllipse($brush, [single]($cx - $dot), [single]($cy - $dot), [single](2 * $dot), [single](2 * $dot))

    $bmp.Save((Join-Path $assets $Out), [System.Drawing.Imaging.ImageFormat]::Png)
    $g.Dispose()
    $bmp.Dispose()
    $pen.Dispose()
    $brush.Dispose()
    Write-Output "wrote $Out"
}

Draw-Mark -Size 1024 -Out 'icon.png' -WithBackground $true -Scale 1.0
Draw-Mark -Size 1024 -Out 'android-icon-foreground.png' -WithBackground $false -Scale 0.66
Draw-Mark -Size 1024 -Out 'android-icon-monochrome.png' -WithBackground $false -Scale 0.66
Draw-Mark -Size 1024 -Out 'splash-icon.png' -WithBackground $false -Scale 0.9

$bg = New-Object System.Drawing.Bitmap(1024, 1024, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
$bgGraphics = [System.Drawing.Graphics]::FromImage($bg)
$bgGraphics.Clear($paper)
$bg.Save((Join-Path $assets 'android-icon-background.png'), [System.Drawing.Imaging.ImageFormat]::Png)
$bgGraphics.Dispose()
$bg.Dispose()
Write-Output 'wrote android-icon-background.png'

$fav = New-Object System.Drawing.Bitmap(64, 64, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
$favGraphics = [System.Drawing.Graphics]::FromImage($fav)
$favGraphics.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
$favGraphics.Clear($paper)
$source = [System.Drawing.Image]::FromFile((Join-Path $assets 'icon.png'))
$favGraphics.DrawImage($source, 0, 0, 64, 64)
$fav.Save((Join-Path $assets 'favicon.png'), [System.Drawing.Imaging.ImageFormat]::Png)
$source.Dispose()
$favGraphics.Dispose()
$fav.Dispose()
Write-Output 'wrote favicon.png'
