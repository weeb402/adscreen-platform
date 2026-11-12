# Deterministic Video Generation Pipeline (`tools/video`)

## 1. Overview & Principles

To eliminate external dependencies, copyright exposure, and recurring costs, all marketing product videos for AdScreen Platform are generated programmatically via code.

### Core Principles
1. **Zero External/Paid APIs:** No third-party video generation subscriptions or proprietary stock libraries.
2. **Deterministic Time-Seeking:** Every scene exposes `window.seek(t)` where `t` is seconds. Animation states (transforms, opacities, SVG strokes, particle positions) are derived mathematically from `t`. No `requestAnimationFrame` or `setTimeout` wall-clock variance.
3. **Reproducible Playwright Headless Capture:** Chromium renders exact frames at 30 frames per second at full resolution (1920×1080 and 1080×1920 9:16 portrait).
4. **Optimized Multi-Format Encoding:** ffmpeg encodes web-ready MP4 (H.264 High Profile, YUV420p, faststart) and WebM (VP9) with stripped audio (`-an`) to guarantee fast loading on mobile and low memory usage.

---

## 2. Directory Structure

```
tools/video/
├── scenes/
│   ├── v1_standee_hero.html       # Scene 1: Standee ad in shop corridor (16:9 & 9:16)
│   ├── v2_tablet_kiosk.html       # Scene 2: Tablet kiosk PIN exit & recovery
│   ├── v3_dashboard_to_screen.html# Scene 3: Cloud dashboard playlist assign & screen sync
│   └── v4_offline_sync.html       # Scene 4 (Optional): Wi-Fi drop & resilient cache playback
├── render.mjs                     # Playwright frame grabber & ffmpeg encoder script
└── package.json                   # Video tool dependencies
```

---

## 3. The `window.seek(t)` Architecture

Each scene is a self-contained HTML/CSS/SVG file. It must implement:

```javascript
window.seek = function(t) {
  // t: Float representing playback position in seconds (e.g. 1.25)
  // Calculate normalized loop progress:
  const progress = (t % DURATION) / DURATION;
  
  // Update SVG/Canvas elements directly without layout thrashing
  updateSceneElements(progress, t);
};
```

### Benefits:
- Frame `n` at time `n / 30` is completely identical across repeated runs on any machine.
- Start and end frames (e.g., `t = 0.0` and `t = DURATION`) can be mathematically aligned for seamless looping with zero cut seams.

---

## 4. Playwright Capture & ffmpeg Encoding Pipeline

### Step 1: Headless Capture (Playwright)
```javascript
const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
await page.goto(sceneUrl);

for (let frame = 0; frame < totalFrames; frame++) {
  const t = frame / fps;
  await page.evaluate((timestamp) => window.seek(timestamp), t);
  await page.screenshot({ path: `${tempDir}/frame_${String(frame).padStart(5, '0')}.png` });
}
```

### Step 2: ffmpeg Multi-Format Encoding

#### MP4 (H.264 / AVC):
```bash
ffmpeg -y -r 30 -i temp/frame_%05d.png \
  -c:v libx264 -profile:v high -level 4.1 \
  -pix_fmt yuv420p -crf 26 -preset veryfast \
  -movflags +faststart -an \
  apps/landing/public/video/hero.mp4
```

#### WebM (VP9):
```bash
ffmpeg -y -r 30 -i temp/frame_%05d.png \
  -c:v libvpx-vp9 -b:v 0 -crf 32 -preset 1 -an \
  apps/landing/public/video/hero.webm
```

#### Poster Generation (First representative frame):
```bash
ffmpeg -y -ss 00:00:01.000 -i apps/landing/public/video/hero.mp4 \
  -vframes 1 -q:v 2 \
  apps/landing/public/video/hero-poster.webp
```

---

## 5. Video Target Budgets & Specifications

| Video ID | Title | Aspect Ratio | Dimensions | Duration | Target Max Size | Formats |
|---|---|---|---|---|---|---|
| **V1** | Standee Ad (Hero) | 16:9 & 9:16 | 1920×1080 / 1080×1920 | ~10s | ≤ 3.0 MB (MP4) | MP4, WebM, WebP Poster |
| **V2** | Tablet Kiosk & Secure Exit | 16:9 | 1920×1080 | ~8s | ≤ 2.0 MB (MP4) | MP4, WebM, WebP Poster |
| **V3** | Dashboard to Screen | 16:9 | 1920×1080 | ~10s | ≤ 2.0 MB (MP4) | MP4, WebM, WebP Poster |
| **V4** (Opt) | Offline Resilient Playback | 16:9 | 1920×1080 | ~8s | ≤ 1.5 MB (MP4) | MP4, WebM, WebP Poster |

---

## 6. Validation & Quality Checks (`ffprobe`)

During Phase L2, the pipeline prints an automated validation table:
```bash
ffprobe -v error -select_streams v:0 -show_entries stream=width,height,duration,codec_name -of default=noprint_wrappers=1 <file>
```
Any video exceeding file size budgets or failing seamless loop verification triggers automatic bitrate/CRF adjustments.
