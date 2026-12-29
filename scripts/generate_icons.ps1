Add-Type -AssemblyName System.Drawing

function Generate-WherezitIcons {
    $assetsDir = Join-Path (Split-Path -Parent $PSScriptRoot) 'assets/images'
    
    # Helper to draw the brand motif
    # Center: (cx, cy), scale: float
    function Draw-Motif($g, [float]$cx, [float]$cy, [float]$scale, [bool]$includeShadow) {
        $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
        $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
        $g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality

        # Base dimensions at scale 1.0 (centered at cx, cy)
        # Tote width ~ 360, height ~ 220
        # Pin width ~ 180, height ~ 260
        
        # 1. Subtle soft shadow under tote
        if ($includeShadow) {
            $shadowBrush = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(35, 15, 23, 42))
            $g.FillEllipse($shadowBrush, ($cx - 190 * $scale), ($cy + 130 * $scale), (380 * $scale), (50 * $scale))
            $shadowBrush.Dispose()
        }

        # 2. Storage Tote / Box (Isometric front view)
        # Box Body - Deep Teal Gradient
        $boxRect = New-Object System.Drawing.RectangleF(($cx - 170 * $scale), ($cy - 30 * $scale), (340 * $scale), (190 * $scale))
        $boxGradient = New-Object System.Drawing.Drawing2D.LinearGradientBrush(
            $boxRect,
            [System.Drawing.Color]::FromArgb(255, 79, 138, 139),  # #4F8A8B (Brand Teal)
            [System.Drawing.Color]::FromArgb(255, 43, 85, 86),    # Deep Teal
            [System.Drawing.Drawing2D.LinearGradientMode]::Vertical
        )
        
        # Rounded box body path
        $boxRadius = 28 * $scale
        $boxPath = New-Object System.Drawing.Drawing2D.GraphicsPath
        $bx = $cx - 165 * $scale
        $by = $cy - 20 * $scale
        $bw = 330 * $scale
        $bh = 175 * $scale
        $d = $boxRadius * 2

        $boxPath.AddArc($bx, $by, $d, $d, 180, 90)
        $boxPath.AddArc($bx + $bw - $d, $by, $d, $d, 270, 90)
        $boxPath.AddArc($bx + $bw - $d, $by + $bh - $d, $d, $d, 0, 90)
        $boxPath.AddArc($bx, $by + $bh - $d, $d, $d, 90, 90)
        $boxPath.CloseFigure()
        $g.FillPath($boxGradient, $boxPath)

        # Subtle front panel bevel / inner shading
        $innerRect = New-Object System.Drawing.RectangleF(($bx + 16 * $scale), ($by + 28 * $scale), ($bw - 32 * $scale), ($bh - 44 * $scale))
        $innerBrush = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(40, 255, 255, 255))
        $innerPen = New-Object System.Drawing.Pen([System.Drawing.Color]::FromArgb(60, 255, 255, 255), (3 * $scale))
        $g.DrawRectangle($innerPen, $innerRect.X, $innerRect.Y, $innerRect.Width, $innerRect.Height)
        $innerBrush.Dispose()
        $innerPen.Dispose()

        # Storage Box Lip / Rim (Top overlapping collar)
        $lipRect = New-Object System.Drawing.RectangleF(($cx - 185 * $scale), ($cy - 48 * $scale), (370 * $scale), (42 * $scale))
        $lipGradient = New-Object System.Drawing.Drawing2D.LinearGradientBrush(
            $lipRect,
            [System.Drawing.Color]::FromArgb(255, 107, 174, 175), # Highlight Teal
            [System.Drawing.Color]::FromArgb(255, 63, 115, 116),  # Mid Teal
            [System.Drawing.Drawing2D.LinearGradientMode]::Vertical
        )
        $lipRadius = 14 * $scale
        $lipPath = New-Object System.Drawing.Drawing2D.GraphicsPath
        $lx = $lipRect.X
        $ly = $lipRect.Y
        $lw = $lipRect.Width
        $lh = $lipRect.Height
        $ld = $lipRadius * 2
        $lipPath.AddArc($lx, $ly, $ld, $ld, 180, 90)
        $lipPath.AddArc($lx + $lw - $ld, $ly, $ld, $ld, 270, 90)
        $lipPath.AddArc($lx + $lw - $ld, $ly + $lh - $ld, $ld, $ld, 0, 90)
        $lipPath.AddArc($lx, $ly + $lh - $ld, $ld, $ld, 90, 90)
        $lipPath.CloseFigure()
        $g.FillPath($lipGradient, $lipPath)

        # Tote Handle Cutout (in the center of front wall)
        $handlePath = New-Object System.Drawing.Drawing2D.GraphicsPath
        $hx = $cx - 45 * $scale
        $hy = $cy + 40 * $scale
        $hw = 90 * $scale
        $hh = 24 * $scale
        $hr = 12 * $scale
        $hd = $hr * 2
        $handlePath.AddArc($hx, $hy, $hd, $hd, 180, 90)
        $handlePath.AddArc($hx + $hw - $hd, $hy, $hd, $hd, 270, 90)
        $handlePath.AddArc($hx + $hw - $hd, $hy + $hh - $hd, $hd, $hd, 0, 90)
        $handlePath.AddArc($hx, $hy + $hh - $hd, $hd, $hd, 90, 90)
        $handlePath.CloseFigure()
        $handleBrush = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(200, 30, 58, 60))
        $g.FillPath($handleBrush, $handlePath)
        $handleBrush.Dispose()
        $handlePath.Dispose()

        # 3. Location Pin Marker emerging from the box
        # Pin top center is at (cx, cy - 140 * scale)
        # Radius ~ 75 * scale, Total height ~ 200 * scale
        $pinTopY = $cy - 215 * $scale
        $pinRadius = 78 * $scale
        $pinCenterX = $cx
        $pinCenterY = $pinTopY + $pinRadius
        $pinTipY = $cy - 20 * $scale

        $pinPath = New-Object System.Drawing.Drawing2D.GraphicsPath
        # Arc for upper dome of the pin (from ~35 deg down to 145 deg)
        $pinPath.AddArc(($pinCenterX - $pinRadius), ($pinCenterY - $pinRadius), ($pinRadius * 2), ($pinRadius * 2), 205, 130)
        # Line down to the pinpoint
        $pinPath.AddLine(($pinCenterX + $pinRadius * 0.88), ($pinCenterY + $pinRadius * 0.45), $pinCenterX, $pinTipY)
        # Line back up to left curve
        $pinPath.AddLine($pinCenterX, $pinTipY, ($pinCenterX - $pinRadius * 0.88), ($pinCenterY + $pinRadius * 0.45))
        $pinPath.CloseFigure()

        # Pin Gradient - Warm Vibrant Amber / Orange to highlight discovery
        $pinRect = New-Object System.Drawing.RectangleF(($pinCenterX - $pinRadius), $pinTopY, ($pinRadius * 2), ($pinTipY - $pinTopY))
        $pinGradient = New-Object System.Drawing.Drawing2D.LinearGradientBrush(
            $pinRect,
            [System.Drawing.Color]::FromArgb(255, 251, 191, 36), # Vibrant Amber #FBBF24
            [System.Drawing.Color]::FromArgb(255, 234, 88, 12),   # Deep Amber-Orange #EA580C
            [System.Drawing.Drawing2D.LinearGradientMode]::Vertical
        )
        $g.FillPath($pinGradient, $pinPath)

        # White Pin Center Core / Hole
        $coreRadius = 30 * $scale
        $coreBrush = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(255, 255, 255, 255))
        $g.FillEllipse($coreBrush, ($pinCenterX - $coreRadius), ($pinCenterY - $coreRadius), ($coreRadius * 2), ($coreRadius * 2))
        $coreBrush.Dispose()

        # Subtle search ring / pulse around the pin head
        $pulsePen = New-Object System.Drawing.Pen([System.Drawing.Color]::FromArgb(120, 251, 191, 36), (5 * $scale))
        $pulseR = 98 * $scale
        $g.DrawArc($pulsePen, ($pinCenterX - $pulseR), ($pinCenterY - $pulseR), ($pulseR * 2), ($pulseR * 2), 200, 140)
        $pulsePen.Dispose()

        # Cleanup
        $boxGradient.Dispose()
        $boxPath.Dispose()
        $lipGradient.Dispose()
        $lipPath.Dispose()
        $pinGradient.Dispose()
        $pinPath.Dispose()
    }

    # 1. Generate icon.png (1024x1024, crisp flat background, perfect for iOS / App Store)
    $bmpIcon = New-Object System.Drawing.Bitmap(1024, 1024, [System.Drawing.Imaging.PixelFormat]::Format32bppRgb)
    $gIcon = [System.Drawing.Graphics]::FromImage($bmpIcon)
    # Background: clean modern warm white #F8FAF9
    $bgBrush = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(255, 248, 250, 249))
    $gIcon.FillRectangle($bgBrush, 0, 0, 1024, 1024)
    $bgBrush.Dispose()

    # Draw subtle soft background accent circle
    $accentBrush = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(255, 235, 243, 243))
    $gIcon.FillEllipse($accentBrush, 92, 92, 840, 840)
    $accentBrush.Dispose()

    # Draw motif scaled to fit standard 1024x1024
    Draw-Motif $gIcon 512 550 1.65 $true
    $gIcon.Dispose()
    $bmpIcon.Save("$assetsDir\icon.png", [System.Drawing.Imaging.ImageFormat]::Png)
    $bmpIcon.Dispose()
    Write-Host "Generated: icon.png (1024x1024)"

    # 2. Generate adaptive-icon.png (1024x1024, transparent background, glyph in central 66% safe zone = 675px)
    $bmpAdaptive = New-Object System.Drawing.Bitmap(1024, 1024, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
    $gAdaptive = [System.Drawing.Graphics]::FromImage($bmpAdaptive)
    $gAdaptive.Clear([System.Drawing.Color]::Transparent)
    # Scale to ~1.30 so entire artwork + shadow fits comfortably in 600px diameter (safely inside 675px mask)
    Draw-Motif $gAdaptive 512 535 1.28 $true
    $gAdaptive.Dispose()
    $bmpAdaptive.Save("$assetsDir\adaptive-icon.png", [System.Drawing.Imaging.ImageFormat]::Png)
    $bmpAdaptive.Dispose()
    Write-Host "Generated: adaptive-icon.png (1024x1024, safe-zone compliant)"

    # 3. Generate splash-icon.png (1024x1024, transparent or clean background for splash screen)
    $bmpSplash = New-Object System.Drawing.Bitmap(1024, 1024, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
    $gSplash = [System.Drawing.Graphics]::FromImage($bmpSplash)
    $gSplash.Clear([System.Drawing.Color]::Transparent)
    Draw-Motif $gSplash 512 525 1.50 $true
    $gSplash.Dispose()
    $bmpSplash.Save("$assetsDir\splash-icon.png", [System.Drawing.Imaging.ImageFormat]::Png)
    $bmpSplash.Dispose()
    Write-Host "Generated: splash-icon.png (1024x1024)"

    # 4. Generate favicon.png (48x48)
    $bmpFavicon = New-Object System.Drawing.Bitmap(48, 48, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
    $gFav = [System.Drawing.Graphics]::FromImage($bmpFavicon)
    $gFav.Clear([System.Drawing.Color]::Transparent)
    # Draw scaled for 48x48
    Draw-Motif $gFav 24 26 0.075 $false
    $gFav.Dispose()
    $bmpFavicon.Save("$assetsDir\favicon.png", [System.Drawing.Imaging.ImageFormat]::Png)
    $bmpFavicon.Dispose()
    Write-Host "Generated: favicon.png (48x48)"
}

Generate-WherezitIcons
