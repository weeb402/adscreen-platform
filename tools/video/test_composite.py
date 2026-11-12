import cv2
import numpy as np

def test_single_frame():
    video_path = "d:/Add APK/apps/landing/public/video/fullbleed_billboard.mp4"
    cap = cv2.VideoCapture(video_path)
    cap.set(cv2.CAP_PROP_POS_MSEC, 2000)
    ret, frame = cap.read()
    cap.release()

    if not ret:
        raise ValueError("Could not read frame from video")

    h, w = frame.shape[:2]

    ad_img = cv2.imread("d:/Add APK/apps/landing/public/media/billboard-ads/ad1_adscreen.jpg")
    adh, adw = ad_img.shape[:2]

    # Destination quad on 1280x720 video:
    # Slightly expand by 1-2px so no white edge peeks out
    dst_pts = np.float32([
        [161.0, 97.0],  # TL
        [521.0, 110.0], # TR
        [527.0, 362.0], # BR
        [172.0, 314.0], # BL
    ])
    src_pts = np.float32([
        [0, 0],
        [adw, 0],
        [adw, adh],
        [0, adh],
    ])

    M = cv2.getPerspectiveTransform(src_pts, dst_pts)
    warped_ad = cv2.warpPerspective(ad_img, M, (w, h), flags=cv2.INTER_LANCZOS4)

    # Create mask for the billboard polygon
    mask = np.zeros((h, w), dtype=np.uint8)
    cv2.fillPoly(mask, [np.int32(dst_pts)], 255)

    # Soften the mask edge by 1px for natural antialiased seam
    mask_blur = cv2.GaussianBlur(mask, (3, 3), 0)
    alpha = (mask_blur.astype(np.float32) / 255.0)[:, :, np.newaxis]

    # Add realistic lighting: billboard lamps at top shine down slightly
    # Create a subtle gradient across the quad
    grad_mask = np.zeros((h, w), dtype=np.float32)
    for y in range(int(dst_pts[0][1]), int(dst_pts[2][1])):
        factor = 1.0 - 0.15 * ((y - dst_pts[0][1]) / (dst_pts[2][1] - dst_pts[0][1]))
        grad_mask[y, :] = factor
    grad_mask = np.clip(grad_mask, 0.85, 1.05)[:, :, np.newaxis]
    lit_ad = np.clip(warped_ad.astype(np.float32) * grad_mask, 0, 255).astype(np.uint8)

    # Composite: Frame * (1 - alpha) + LitAd * alpha
    composite = (frame.astype(np.float32) * (1.0 - alpha) + lit_ad.astype(np.float32) * alpha).astype(np.uint8)

    out_path = "C:/Users/ADMIN/.gemini/antigravity/brain/314b32d6-3017-43d8-8e87-109310be3361/test_composite_frame.jpg"
    cv2.imwrite(out_path, composite)
    print("Saved test composite frame to:", out_path)

if __name__ == "__main__":
    test_single_frame()
