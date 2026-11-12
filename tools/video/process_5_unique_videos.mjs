import { execSync } from "child_process";
import fs from "fs";
import path from "path";

const FFMPEG = "d:\\Add APK\\apps\\landing\\node_modules\\@ffmpeg-installer\\win32-x64\\ffmpeg.exe";
const DOWNLOADS = "d:\\Add APK\\tools\\video\\downloads";
const TARGET_DIR = "d:\\Add APK\\apps\\landing\\public\\video";

if (!fs.existsSync(TARGET_DIR)) {
  fs.mkdirSync(TARGET_DIR, { recursive: true });
}

const clips = [
  {
    name: "hero_city",
    source: path.join(DOWNLOADS, "times_square_day.mp4"),
    duration: 8,
    start: "00:00:01",
  },
  {
    name: "v1_retail",
    source: path.join(DOWNLOADS, "shopping_mall.mp4"),
    duration: 8,
    start: "00:00:01",
  },
  {
    name: "v2_cafe",
    source: path.join(DOWNLOADS, "cafe_ad.mp4"),
    duration: 8,
    start: "00:00:01",
  },
  {
    name: "v3_showroom",
    source: path.join(DOWNLOADS, "dubai_billboard.mp4"),
    duration: 6,
    start: "00:00:01",
  },
  {
    name: "fullbleed_billboard",
    source: path.join(DOWNLOADS, "outdoor_billboard.mp4"),
    duration: 10,
    start: "00:00:01",
  },
];

console.log("Processing 5 completely unique videos with fast ffmpeg...");

for (const clip of clips) {
  console.log(`\nProcessing ${clip.name} from ${path.basename(clip.source)}...`);
  const outMp4 = path.join(TARGET_DIR, `${clip.name}.mp4`);
  const outWebm = path.join(TARGET_DIR, `${clip.name}.webm`);
  const outPoster = path.join(TARGET_DIR, `${clip.name}_poster.jpg`);

  // 1. Generate MP4 (H.264, 1280x720, faststart, crf 20 for sharp clarity)
  const cmdMp4 = `"${FFMPEG}" -y -ss ${clip.start} -i "${clip.source}" -t ${clip.duration} -vf "scale=1280:720:force_original_aspect_ratio=decrease,pad=1280:720:(ow-iw)/2:(oh-ih)/2,format=yuv420p" -c:v libx264 -preset ultrafast -crf 20 -movflags +faststart -an "${outMp4}"`;
  execSync(cmdMp4, { stdio: "inherit" });

  // 2. Generate WebM (VP8/VP9, 1280x720, fast deadline, threads 8)
  const cmdWebm = `"${FFMPEG}" -y -ss ${clip.start} -i "${clip.source}" -t ${clip.duration} -vf "scale=1280:720:force_original_aspect_ratio=decrease,pad=1280:720:(ow-iw)/2:(oh-ih)/2" -c:v libvpx -b:v 1500k -crf 24 -threads 8 -deadline realtime -cpu-used 4 -an "${outWebm}"`;
  execSync(cmdWebm, { stdio: "inherit" });

  // 3. Extract high-res poster JPEG
  const cmdPoster = `"${FFMPEG}" -y -ss ${clip.start} -i "${clip.source}" -vframes 1 -q:v 2 "${outPoster}"`;
  execSync(cmdPoster, { stdio: "inherit" });

  const statMp4 = fs.statSync(outMp4);
  const statWebm = fs.statSync(outWebm);
  console.log(`  -> ${clip.name}.mp4: ${(statMp4.size / 1024 / 1024).toFixed(2)} MB`);
  console.log(`  -> ${clip.name}.webm: ${(statWebm.size / 1024 / 1024).toFixed(2)} MB`);
}

console.log("\nAll 5 unique videos generated!");
