import os
from PIL import Image, ImageDraw, ImageFont

OUTPUT_DIR = "d:/Add APK/apps/landing/public/media/billboard-ads"
os.makedirs(OUTPUT_DIR, exist_ok=True)

WIDTH = 1280
HEIGHT = 720

def get_font(size, bold=True):
    # Try Windows system fonts
    font_paths = [
        "C:/Windows/Fonts/ariblk.ttf", # Arial Black
        "C:/Windows/Fonts/arialbd.ttf", # Arial Bold
        "C:/Windows/Fonts/impact.ttf", # Impact
        "C:/Windows/Fonts/segoeuib.ttf", # Segoe UI Bold
    ] if bold else [
        "C:/Windows/Fonts/arial.ttf",
        "C:/Windows/Fonts/segoeui.ttf",
    ]
    for p in font_paths:
        if os.path.exists(p):
            try:
                return ImageFont.truetype(p, size)
            except Exception:
                continue
    return ImageFont.load_default()

def create_ad1():
    # AdScreen Platform
    img = Image.new("RGB", (WIDTH, HEIGHT), color="#D60002")
    draw = ImageDraw.Draw(img)
    
    # Border accent
    draw.rectangle([24, 24, WIDTH - 24, HEIGHT - 24], outline="#FFFFFF", width=6)
    
    # Category tag
    font_tag = get_font(32, bold=True)
    draw.text((80, 90), "COMMERCIAL DIGITAL SIGNAGE", fill="#FFFFFF", font=font_tag)
    
    # Main Headline
    font_main = get_font(96, bold=True)
    draw.text((80, 160), "ADSCREEN\nPLATFORM", fill="#FFFFFF", font=font_main, spacing=16)
    
    # Sub-headline
    font_sub = get_font(44, bold=True)
    draw.text((80, 420), "TURN ANY DISPLAY INTO AN AD SCREEN", fill="#000000", font=font_sub)
    
    # Bottom strip
    draw.rectangle([24, HEIGHT - 130, WIDTH - 24, HEIGHT - 24], fill="#000000")
    font_foot = get_font(36, bold=True)
    draw.text((80, HEIGHT - 98), "CLOUD-CONTROLLED STANDEES • INSTANT PAIRING", fill="#FFFFFF", font=font_foot)
    
    img.save(os.path.join(OUTPUT_DIR, "ad1_adscreen.jpg"), quality=95)
    print("Created ad1_adscreen.jpg")

def create_ad2():
    # Retail Sale Banner
    img = Image.new("RGB", (WIDTH, HEIGHT), color="#0F0F0F")
    draw = ImageDraw.Draw(img)
    
    # Red corner block
    draw.polygon([(0, 0), (450, 0), (0, 450)], fill="#D60002")
    font_corner = get_font(36, bold=True)
    draw.text((40, 90), "EXCLUSIVE", fill="#FFFFFF", font=font_corner)
    
    # Tag
    font_tag = get_font(36, bold=True)
    draw.text((480, 100), "PREMIUM RETAIL STORE", fill="#D60002", font=font_tag)
    
    # Big Headline
    font_main = get_font(92, bold=True)
    draw.text((480, 170), "MID-SEASON\nSALE 50% OFF", fill="#FFFFFF", font=font_main, spacing=16)
    
    # Pill box for CTA
    draw.rounded_rectangle([480, 440, 980, 530], radius=24, fill="#D60002")
    font_btn = get_font(38, bold=True)
    draw.text((520, 462), "VISIT 2ND FLOOR SHOWROOM", fill="#FFFFFF", font=font_btn)
    
    # Bottom bar
    draw.rectangle([0, HEIGHT - 80, WIDTH, HEIGHT], fill="#222222")
    font_foot = get_font(30, bold=False)
    draw.text((60, HEIGHT - 55), "LIMITED TIME OFFER • VALID ON ALL CLOTHING & ACCESSORIES", fill="#CCCCCC", font=font_foot)
    
    img.save(os.path.join(OUTPUT_DIR, "ad2_retail.jpg"), quality=95)
    print("Created ad2_retail.jpg")

def create_ad3():
    # Artisan Cafe Promo
    img = Image.new("RGB", (WIDTH, HEIGHT), color="#1A1816")
    draw = ImageDraw.Draw(img)
    
    # Top red accent bar
    draw.rectangle([0, 0, WIDTH, 28], fill="#D60002")
    
    font_tag = get_font(32, bold=True)
    draw.text((80, 80), "METRO ARTISAN CAFE", fill="#E6C280", font=font_tag)
    
    font_main = get_font(88, bold=True)
    draw.text((80, 150), "MORNING BREW\n& FRESH PASTRY", fill="#FFFFFF", font=font_main, spacing=16)
    
    font_sub = get_font(42, bold=True)
    draw.text((80, 390), "SPECIAL COMBO ONLY $4.99", fill="#D60002", font=font_sub)
    
    # Divider
    draw.line([(80, 470), (WIDTH - 80, 470)], fill="#333333", width=3)
    
    font_details = get_font(36, bold=False)
    draw.text((80, 510), "EVERY MORNING UNTIL 11:00 AM • COUNTER & DRIVE-THRU", fill="#D0D0D0", font=font_details)
    
    img.save(os.path.join(OUTPUT_DIR, "ad3_cafe.jpg"), quality=95)
    print("Created ad3_cafe.jpg")

def create_ad4():
    # Tech Product Launch
    img = Image.new("RGB", (WIDTH, HEIGHT), color="#FFFFFF")
    draw = ImageDraw.Draw(img)
    
    # Outer frame
    draw.rectangle([20, 20, WIDTH - 20, HEIGHT - 20], outline="#D60002", width=12)
    
    font_tag = get_font(32, bold=True)
    draw.text((80, 80), "NEW HARDWARE RELEASE", fill="#D60002", font=font_tag)
    
    font_main = get_font(90, bold=True)
    draw.text((80, 150), "ULTRA 4K VERTICAL\nCOMMERCIAL STANDEE", fill="#0A0A0A", font=font_main, spacing=16)
    
    font_sub = get_font(38, bold=True)
    draw.text((80, 410), "55\" HIGH BRIGHTNESS • ANTI-GLARE • 24/7 RATED", fill="#555555", font=font_sub)
    
    draw.rounded_rectangle([80, 490, 680, 580], radius=16, fill="#0A0A0A")
    font_cta = get_font(36, bold=True)
    draw.text((120, 515), "ORDER NOW • FREE SETUP", fill="#FFFFFF", font=font_cta)
    
    img.save(os.path.join(OUTPUT_DIR, "ad4_standee.jpg"), quality=95)
    print("Created ad4_standee.jpg")

if __name__ == "__main__":
    create_ad1()
    create_ad2()
    create_ad3()
    create_ad4()
    print("All 4 billboard ads generated.")
