import os
import shutil
import subprocess
import cv2
import numpy as np

FFMPEG = "d:/Add APK/apps/landing/node_modules/@ffmpeg-installer/win32-x64/ffmpeg.exe"
SOURCE_VIDEO = "d:/Add APK/tools/video/downloads/outdoor_billboard.mp4"
ADS_DIR = "d:/Add APK/apps/landing/public/media/billboard-ads"
TARGET_DIR = "d:/Add APK/apps/landing/public/video"
WEB_TARGET_DIR = "d:/Add APK/apps/web/public/video"

os.makedirs(TARGET_DIR, exist_ok=True)
os.makedirs(WEB_TARGET_DIR, exist_ok=True)

WIDTH = 1280
HEIGHT = 720
SS = 2  # 2x supersampling for zero jagged/pixelated edges
SS_W = WIDTH * SS
SS_H = HEIGHT * SS
FPS = 30
DURATION_SEC = 12
TOTAL_FRAMES = DURATION_SEC * FPS

# Subpixel billboard corners in 1280x720 space
DST_PTS_1X = np.float32([
    [159.5, 96.0],   # Top-Left
    [521.5, 109.0],  # Top-Right
    [527.5, 362.5],  # Bottom-Right
    [171.2, 314.8],  # Bottom-Left
])
DST_PTS_2X = DST_PTS_1X * SS

# Load the 4 commercial campaign creatives
ad_files = [
    os.path.join(ADS_DIR, "ad1_adscreen.jpg"),
    os.path.join(ADS_DIR, "ad2_retail.jpg"),
    os.path.join(ADS_DIR, "ad3_cafe.jpg"),
    os.path.join(ADS_DIR, "ad4_standee.jpg"),
]

raw_ads = []
for f in ad_files:
    img = cv2.imread(f)
    if img is None:
        raise ValueError(f"Could not load ad {f}")
    raw_ads.append(img)


def build_billboard_maps():
    """
    Build 2x-supersampled anti-aliased alpha mask, interior bezel vignette,
    and spotlight illumination gradient so creatives look naturally lit
    inside the highway billboard truss frame.
    """
    # 1. Exact supersampled polygon mask -> downscale with INTER_AREA for crisp AA
    mask_2x = np.zeros((SS_H, SS_W), dtype=np.float32)
    cv2.fillPoly(mask_2x, [np.int32(np.round(DST_PTS_2X))], 1.0)
    # Slight optical edge feather in 2x space (~1.5px -> 0.75px at 1x)
    mask_2x = cv2.GaussianBlur(mask_2x, (5, 5), 0.9)
    alpha_1x = cv2.resize(mask_2x, (WIDTH, HEIGHT), interpolation=cv2.INTER_AREA)
    alpha_1x = np.clip(alpha_1x, 0.0, 1.0)[:, :, np.newaxis]

    # 2. Inner frame vignette / ambient occlusion in source ad space (so recessed bezel shadows follow perspective)
    ad_h, ad_w = 768, 1376
    vy = np.linspace(-1.0, 1.0, ad_h, dtype=np.float32)[:, np.newaxis]
    vx = np.linspace(-1.0, 1.0, ad_w, dtype=np.float32)[np.newaxis, :]

    # Natural overhead floodlight falloff: slightly brighter near top floodlights, deeper toward bottom
    top_light = 1.02 - 0.14 * ((vy + 1.0) * 0.5) ** 1.3
    # Soft corner/edge vignette matching real billboard lighting falloff
    edge_x = 1.0 - 0.10 * np.power(np.abs(vx), 5.0)
    edge_y = 1.0 - 0.10 * np.power(np.abs(vy), 5.0)
    # Recessed dark bezel border shadow (inner ~12px in 1376x768 ad space -> ~3px on billboard)
    dist_left = np.arange(ad_w, dtype=np.float32)[np.newaxis, :]
    dist_right = (ad_w - 1 - dist_left)
    dist_top = np.arange(ad_h, dtype=np.float32)[:, np.newaxis]
    dist_bot = (ad_h - 1 - dist_top)
    min_edge_dist = np.minimum(np.minimum(dist_left, dist_right), np.minimum(dist_top, dist_bot))
    bezel_ao = np.clip(0.58 + 0.42 * (min_edge_dist / 12.0), 0.58, 1.0)

    # Simulate slight overhead spotlight cones along top edge (7 lamps across the span)
    lamp_centers = np.linspace(-0.78, 0.78, 7)
    cones = np.zeros((ad_h, ad_w), dtype=np.float32)
    top_weight = np.exp(-2.8 * ((vy + 1.0) * 0.5))
    for cx in lamp_centers:
        cones += np.exp(-((vx - cx) ** 2) / 0.032) * top_weight
    spotlight_boost = 1.0 + 0.055 * cones

    shading_map = (top_light * edge_x * edge_y * bezel_ao * spotlight_boost)[:, :, np.newaxis]
    return alpha_1x, shading_map


def prepare_warped_ads(shading_map):
    """
    Grade each creative for night illuminated billboard realism, warp into 2x space,
    apply subtle lens softness matching the background night footage, and downsample cleanly.
    """
    ad_h, ad_w = 768, 1376
    src_pts = np.float32([[0, 0], [ad_w, 0], [ad_w, ad_h], [0, ad_h]])
    M_2x = cv2.getPerspectiveTransform(src_pts, DST_PTS_2X)

    warped_1x = []
    for raw in raw_ads:
        if raw.shape[0] != ad_h or raw.shape[1] != ad_w:
            raw = cv2.resize(raw, (ad_w, ad_h), interpolation=cv2.INTER_AREA)

        # Gentle night contrast + ambient sky bounce in deep shadows (BGR)
        graded = raw.astype(np.float32)
        graded = graded * 0.90 + np.array([13.0, 10.0, 9.0], dtype=np.float32)
        # Apply overhead spotlights + bezel occlusion shading BEFORE warp
        graded = np.clip(graded * shading_map, 0.0, 255.0)

        # Slight pre-filter before downscale warp avoids aliasing high-frequency typography
        graded_soft = cv2.GaussianBlur(graded, (3, 3), 0.55)

        # Warp onto 2x canvas with high-order Lanczos
        w_2x = cv2.warpPerspective(
            graded_soft,
            M_2x,
            (SS_W, SS_H),
            flags=cv2.INTER_LANCZOS4,
            borderMode=cv2.BORDER_REPLICATE,
        )

        # Subtle lens optics match (cinema night camera softness) + crisp INTER_AREA 2x->1x
        w_2x = cv2.GaussianBlur(w_2x, (3, 3), 0.45)
        w_1x = cv2.resize(w_2x, (WIDTH, HEIGHT), interpolation=cv2.INTER_AREA)
        warped_1x.append(np.clip(w_1x, 0.0, 255.0).astype(np.float32))

    return warped_1x


def get_blended_ad(frame_idx, warped_ads):
    ad_duration = TOTAL_FRAMES / len(warped_ads)  # 90 frames (3.0s per ad)
    fade_duration = 16.0  # smooth 0.53s crossfade

    current_slot = int(frame_idx // ad_duration) % len(warped_ads)
    next_slot = (current_slot + 1) % len(warped_ads)
    slot_progress = frame_idx - (current_slot * ad_duration)

    if slot_progress > (ad_duration - fade_duration):
        t = (slot_progress - (ad_duration - fade_duration)) / fade_duration
        # Smoothstep easing for natural LED billboard fade
        t = t * t * (3.0 - 2.0 * t)
        return warped_ads[current_slot] * (1.0 - t) + warped_ads[next_slot] * t
    return warped_ads[current_slot]


def render():
    print(f"Preparing photorealistic 2x supersampled billboard composite...")
    alpha_1x, shading_map = build_billboard_maps()
    warped_ads = prepare_warped_ads(shading_map)

    cap = cv2.VideoCapture(SOURCE_VIDEO)
    if not cap.isOpened():
        raise RuntimeError(f"Could not open source video: {SOURCE_VIDEO}")

    # Start smoothly at frame 15 so highway cars & light trails are continuous for full 12s
    cap.set(cv2.CAP_PROP_POS_FRAMES, 15)

    mp4_target = os.path.join(TARGET_DIR, "fullbleed_billboard.mp4")
    web_mp4_target = os.path.join(WEB_TARGET_DIR, "fullbleed_billboard.mp4")
    webm_target = os.path.join(TARGET_DIR, "fullbleed_billboard.webm")
    web_webm_target = os.path.join(WEB_TARGET_DIR, "fullbleed_billboard.webm")

    # Pipe raw BGR24 frames straight to FFmpeg (ZERO MJPG intermediate blocking!)
    cmd_mp4 = [
        FFMPEG, "-y",
        "-f", "rawvideo",
        "-vcodec", "rawvideo",
        "-s", f"{WIDTH}x{HEIGHT}",
        "-pix_fmt", "bgr24",
        "-r", str(FPS),
        "-i", "-",
        "-c:v", "libx264",
        "-crf", "15",
        "-preset", "slow",
        "-tune", "film",
        "-pix_fmt", "yuv420p",
        "-movflags", "+faststart",
        mp4_target,
    ]
    proc_mp4 = subprocess.Popen(cmd_mp4, stdin=subprocess.PIPE)

    rng = np.random.default_rng(42)
    poster_saved = False

    # Also save 1 crop preview per ad into scratch for visual QA
    scratch_dir = r"C:\Users\ADMIN\.gemini\antigravity\brain\314b32d6-3017-43d8-8e87-109310be3361\scratch"
    os.makedirs(scratch_dir, exist_ok=True)
    preview_frames = {0: "preview_ad1.jpg", 95: "preview_ad2.jpg", 185: "preview_ad3.jpg", 275: "preview_ad4.jpg"}

    print(f"Streaming {TOTAL_FRAMES} frames directly to H.264 encoder...")
    for f in range(TOTAL_FRAMES):
        ret, frame = cap.read()
        if not ret:
            cap.set(cv2.CAP_PROP_POS_FRAMES, 15)
            ret, frame = cap.read()
            if not ret:
                break

        if frame.shape[0] != HEIGHT or frame.shape[1] != WIDTH:
            frame = cv2.resize(frame, (WIDTH, HEIGHT), interpolation=cv2.INTER_LANCZOS4)

        ad_layer = get_blended_ad(f, warped_ads)

        # Subtle film sensor grain matching night highway camera
        grain = rng.normal(0.0, 1.15, (HEIGHT, WIDTH, 1)).astype(np.float32)
        ad_grained = np.clip(ad_layer + grain, 0.0, 255.0)

        composite = (frame.astype(np.float32) * (1.0 - alpha_1x) + ad_grained * alpha_1x)
        composite_u8 = np.clip(composite, 0, 255).astype(np.uint8)

        if not poster_saved:
            poster_path = os.path.join(TARGET_DIR, "fullbleed_billboard_poster.jpg")
            web_poster_path = os.path.join(WEB_TARGET_DIR, "fullbleed_billboard_poster.jpg")
            cv2.imwrite(poster_path, composite_u8, [cv2.IMWRITE_JPEG_QUALITY, 95])
            cv2.imwrite(web_poster_path, composite_u8, [cv2.IMWRITE_JPEG_QUALITY, 95])
            poster_saved = True
            print("Saved crisp fullbleed_billboard_poster.jpg")

        if f in preview_frames:
            crop = composite_u8[60:400, 100:600]
            cv2.imwrite(os.path.join(scratch_dir, preview_frames[f]), crop, [cv2.IMWRITE_JPEG_QUALITY, 96])

        proc_mp4.stdin.write(composite_u8.tobytes())

    cap.release()
    proc_mp4.stdin.close()
    ret_code = proc_mp4.wait()
    if ret_code != 0:
        raise RuntimeError(f"FFmpeg MP4 encoding failed with code {ret_code}")

    shutil.copy2(mp4_target, web_mp4_target)
    print(f"Generated crisp MP4: {mp4_target}")

    # Encode high-bitrate WebM cleanly from the lossless-ish CRF 15 MP4
    cmd_webm = [
        FFMPEG, "-y",
        "-i", mp4_target,
        "-c:v", "libvpx",
        "-crf", "14",
        "-b:v", "4M",
        "-pix_fmt", "yuv420p",
        webm_target,
    ]
    subprocess.run(cmd_webm, check=True)
    shutil.copy2(webm_target, web_webm_target)
    print(f"Generated crisp WebM: {webm_target}")
    print("ALL BILLBOARD VIDEO ASSETS RENDERED SUCCESSFULLY!")


if __name__ == "__main__":
    render()
