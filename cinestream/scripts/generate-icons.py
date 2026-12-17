"""
Generate all the image assets needed for CineStream:
  - public/logo.png (the brand logo, used in-app)
  - public/favicon.png (16, 32, 48 — browser tab icon)
  - public/apple-touch-icon.png (180x180 — iOS home screen)
  - public/icon-192.png, icon-512.png (PWA manifest icons)
  - android/app/src/main/res/mipmap-*/ic_launcher.png (Android app icon at all densities)
  - android/app/src/main/res/mipmap-*/ic_launcher_round.png (round variant)
  - android/app/src/main/res/drawable/splash.png (Android splash screen)
  - android/app/src/main/res/values/colors.xml colors for the brand

Source: /home/z/my-project/upload/file_0000000027c881fabe4b9ceacd0d9689.png (1254x1254)
"""

import os
import shutil
from PIL import Image, ImageOps

SRC = "/home/z/my-project/upload/file_0000000027c881fabe4b9ceacd0d9689.png"
PROJECT = "/home/z/my-project"
PUBLIC = f"{PROJECT}/public"

# 1. Copy the original as the brand logo (used in the sidebar/navbar/loading screen)
shutil.copy(SRC, f"{PUBLIC}/logo.png")
print(f"✓ public/logo.png (original 1254x1254)")

# 2. Generate a square favicon PNG at multiple sizes (browser tab icon)
icon = Image.open(SRC).convert("RGBA")
# Pad to square (it's already square 1254x1254, but make sure)
icon = ImageOps.fit(icon, (1024, 1024), Image.LANCZOS)

# Favicon sizes (browser tab + PWA)
favicon_sizes = [16, 32, 48, 180, 192, 512]
for s in favicon_sizes:
    out = icon.resize((s, s), Image.LANCZOS)
    name = "apple-touch-icon.png" if s == 180 else (f"icon-{s}.png" if s in (192, 512) else f"favicon-{s}.png")
    out.save(f"{PUBLIC}/{name}")
    print(f"✓ public/{name} ({s}x{s})")

# Save a 32px as favicon.png (most browsers prefer this size for the tab)
icon.resize((32, 32), Image.LANCZOS).save(f"{PUBLIC}/favicon.png")
print(f"✓ public/favicon.png (32x32, browser tab icon)")

# 3. Android app icon — Capacitor expects these paths under android/app/src/main/res/
# We'll generate them when we create the Android project, but prepare the source
# asset here so the build script can copy them in.
ANDROID_RES = f"{PROJECT}/android/app/src/main/res"
# Capacitor's @capacitor/assets generates the mipmap-* icons from a single source.
# But since we don't have @capacitor/assets installed, we'll generate them ourselves.
# Android launcher icon sizes (per density bucket):
android_densities = {
    "mdpi": 48,
    "hdpi": 72,
    "xhdpi": 96,
    "xxhdpi": 144,
    "xxxhdpi": 192,
}
# Make sure the dir exists (it may not yet — the android/ folder is created later)
os.makedirs(ANDROID_RES, exist_ok=True)
for density, size in android_densities.items():
    out_dir = f"{ANDROID_RES}/mipmap-{density}"
    os.makedirs(out_dir, exist_ok=True)
    icon.resize((size, size), Image.LANCZOS).save(f"{out_dir}/ic_launcher.png")
    # Round variant (Android shows a circular mask for round icons; using the same
    # square image is fine — the OS crops it)
    icon.resize((size, size), Image.LANCZOS).save(f"{out_dir}/ic_launcher_round.png")
    # Foreground (adaptive icon) — the launcher shows this on top of a background color
    fg_dir = f"{ANDROID_RES}/mipmap-{density}"
    icon.resize((size, size), Image.LANCZOS).save(f"{fg_dir}/ic_launcher_foreground.png")
    print(f"✓ android/.../mipmap-{density}/ic_launcher.png ({size}x{size})")

# 4. Splash screen — Android expects a centered logo on a plain background
# Capacitor's default splash is 1080x1920 portrait. We'll generate it with the
# logo centered at ~40% of the screen width.
SPLASH_BG = (16, 19, 31)  # matches the app's --background (dark navy)
splash_w, splash_h = 1080, 1920
splash = Image.new("RGBA", (splash_w, splash_h), SPLASH_BG + (255,))
# Logo at ~40% of width = 432px, centered vertically
logo_size = 432
logo_resized = icon.resize((logo_size, logo_size), Image.LANCZOS)
# Use alpha composite to paste the logo (preserves transparency)
splash.alpha_composite(logo_resized, ((splash_w - logo_size) // 2, (splash_h - logo_size) // 2))
splash.save(f"{ANDROID_RES}/drawable/splash.png")
os.makedirs(f"{ANDROID_RES}/drawable", exist_ok=True)
splash.save(f"{ANDROID_RES}/drawable/splash.png")
print(f"✓ android/.../drawable/splash.png (1080x1920 with centered logo)")

# Also save a portrait + landscape variant for the splash (Capacitor convention)
os.makedirs(f"{ANDROID_RES}/drawable-land", exist_ok=True)
splash_land = Image.new("RGBA", (1920, 1080), SPLASH_BG + (255,))
splash_land.alpha_composite(logo_resized, ((1920 - logo_size) // 2, (1080 - logo_size) // 2))
splash_land.save(f"{ANDROID_RES}/drawable-land/splash.png")
print(f"✓ android/.../drawable-land/splash.png (landscape variant)")

print("\nAll image assets generated.")
