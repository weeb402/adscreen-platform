import cv2
import numpy as np

def detect_corners():
    image_path = "C:/Users/ADMIN/.gemini/antigravity/brain/314b32d6-3017-43d8-8e87-109310be3361/check_fullbleed_frame.jpg"
    img = cv2.imread(image_path)
    if img is None:
        raise ValueError("Could not read image: " + image_path)

    h, w = img.shape[:2]
    print(f"Image dimensions: {w}x{h}")

    # Convert to grayscale
    gray = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)

    # Threshold for pure white/high brightness (> 230)
    _, thresh = cv2.threshold(gray, 230, 255, cv2.THRESH_BINARY)

    # Clean up small noise with morphological close
    kernel = cv2.getStructuringElement(cv2.MORPH_RECT, (5, 5))
    closed = cv2.morphologyEx(thresh, cv2.MORPH_CLOSE, kernel)

    # Find contours
    contours, _ = cv2.findContours(closed, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)

    # Find the largest contour by area
    billboard_contour = None
    max_area = 0
    for c in contours:
        area = cv2.contourArea(c)
        if area > max_area:
            max_area = area
            billboard_contour = c

    if billboard_contour is None:
        raise ValueError("No bright billboard contour found!")

    print(f"Max contour area: {max_area} px^2")

    # Approximate polygon
    epsilon = 0.02 * cv2.arcLength(billboard_contour, True)
    approx = cv2.approxPolyDP(billboard_contour, epsilon, True)

    pts = approx.reshape(-1, 2)
    print(f"Contour vertices found: {len(pts)}")
    if len(pts) != 4:
        # If not 4, use convex hull and minimum bounding quad
        hull = cv2.convexHull(billboard_contour)
        for eps_factor in np.linspace(0.01, 0.08, 100):
            app = cv2.approxPolyDP(hull, eps_factor * cv2.arcLength(hull, True), True)
            if len(app) == 4:
                pts = app.reshape(-1, 2)
                break

    # Sort the 4 corners: top-left, top-right, bottom-right, bottom-left
    # Sum (x + y): smallest is top-left, largest is bottom-right
    # Diff (y - x): smallest is top-right, largest is bottom-left
    rect = np.zeros((4, 2), dtype="float32")
    s = pts.sum(axis=1)
    rect[0] = pts[np.argmin(s)] # TL
    rect[2] = pts[np.argmax(s)] # BR

    diff = np.diff(pts, axis=1)
    rect[1] = pts[np.argmin(diff)] # TR
    rect[3] = pts[np.argmax(diff)] # BL

    tl, tr, br, bl = rect

    print("\n--- DETECTED 4 BILLBOARD CORNERS (Pixels) ---")
    print(f"Top-Left:     x={tl[0]:.1f}, y={tl[1]:.1f}")
    print(f"Top-Right:    x={tr[0]:.1f}, y={tr[1]:.1f}")
    print(f"Bottom-Right: x={br[0]:.1f}, y={br[1]:.1f}")
    print(f"Bottom-Left:  x={bl[0]:.1f}, y={bl[1]:.1f}")

    print("\n--- NORMALIZED COORDINATES (0 to 1) ---")
    print(f"TL_norm: ({tl[0]/w:.6f}, {tl[1]/h:.6f})")
    print(f"TR_norm: ({tr[0]/w:.6f}, {tr[1]/h:.6f})")
    print(f"BR_norm: ({br[0]/w:.6f}, {br[1]/h:.6f})")
    print(f"BL_norm: ({bl[0]/w:.6f}, {bl[1]/h:.6f})")

    # Draw detected quad on image to verify
    debug_img = img.copy()
    cv2.polylines(debug_img, [np.int32(rect)], isClosed=True, color=(0, 0, 255), thickness=3)
    for i, pt in enumerate(rect):
        cv2.circle(debug_img, (int(pt[0]), int(pt[1])), 8, (0, 255, 0), -1)
        cv2.putText(debug_img, f"P{i+1}", (int(pt[0])+10, int(pt[1])+10), cv2.FONT_HERSHEY_SIMPLEX, 0.7, (0, 255, 255), 2)

    cv2.imwrite("C:/Users/ADMIN/.gemini/antigravity/brain/314b32d6-3017-43d8-8e87-109310be3361/detected_billboard_quad.jpg", debug_img)
    print("\nSaved verification image: detected_billboard_quad.jpg")

if __name__ == "__main__":
    detect_corners()
