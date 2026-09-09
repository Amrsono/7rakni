import os
from PIL import Image, ImageDraw, ImageFont, ImageFilter

icons_dir = r"c:\New projects\7rakni\src-tauri\icons"
os.makedirs(icons_dir, exist_ok=True)

# Generate the "SJ" logo provided by the user
size = 512
img = Image.new("RGBA", (size, size), (15, 23, 42, 0)) # Transparent background
draw = ImageDraw.Draw(img)

# 1. Draw glowing rings (Dashed appearance simulated with circles)
# Purple ring
draw.ellipse([40, 60, 470, 450], outline=(139, 92, 246, 180), width=4)
# Cyan ring (tilted)
draw.ellipse([60, 40, 450, 470], outline=(56, 189, 248, 180), width=4)

# 2. Draw the center "SJ" card (Rounded Rectangle)
card_w, card_h = 160, 260
card_x = (size - card_w) // 2
card_y = (size - card_h) // 2
# Gradient-like background for card
for i in range(card_h):
    ratio = i / card_h
    r = int(100 - ratio * 40)
    g = int(150 - ratio * 50)
    b = int(255)
    draw.line([card_x, card_y + i, card_x + card_w, card_y + i], fill=(r, g, b, 255))

# 3. Draw "SJ" text
try:
    # Try to load a bold font, fallback to default
    font = ImageFont.truetype("arialbd.ttf", 120)
except:
    font = ImageFont.load_default()

# Centering text
text = "SJ"
left, top, right, bottom = draw.textbbox((0, 0), text, font=font)
tw, th = right - left, bottom - top
draw.text(((size - tw) // 2, (size - th) // 2 - 10), text, fill=(255, 255, 255, 255), font=font)

# Apply a slight glow/blur to the whole thing for that "AI" look
# img = img.filter(ImageFilter.GaussianBlur(1))

# Export all required icon sizes for Electron and Tauri
sizes = [
    (32, "32x32.png"),
    (128, "128x128.png"),
    (256, "128x128@2x.png"),
    (512, "icon.png")
]

for s, filename in sizes:
    resized = img.resize((s, s), Image.Resampling.LANCZOS)
    resized.save(os.path.join(icons_dir, filename))

# Save ICO file for Windows
ico_sizes = [(16, 16), (24, 24), (32, 32), (48, 48), (64, 64), (128, 128), (256, 256)]
img.save(os.path.join(icons_dir, "icon.ico"), sizes=ico_sizes)

# Save ICNS for macOS
img.save(os.path.join(icons_dir, "icon.icns"))

# Also update the Electron build folder icon
electron_build_dir = r"c:\New projects\7rakni\build"
os.makedirs(electron_build_dir, exist_ok=True)
img.resize((512, 512), Image.Resampling.LANCZOS).save(os.path.join(electron_build_dir, "icon.png"))
img.save(os.path.join(electron_build_dir, "icon.ico"), sizes=ico_sizes)

print("Generated new 'SJ' icons for all platforms!")
