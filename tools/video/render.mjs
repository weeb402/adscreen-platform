import { chromium } from "playwright";
import ffmpegInstaller from "@ffmpeg-installer/ffmpeg";
import ffprobeInstaller from "@ffprobe-installer/ffprobe";
import { execSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const ffmpegPath = ffmpegInstaller.path;
const ffprobePath = ffprobeInstaller.path;

const outputDir = path.resolve("d:/Add APK/apps/landing/public/video");
const tempDir = path.resolve("d:/Add APK/tools/video/temp");
const scenesDir = path.resolve("d:/Add APK/tools/video/scenes");

fs.mkdirSync(outputDir, { recursive: true });
fs.mkdirSync(tempDir, { recursive: true });

const scenes = [
  {
    id: "v1_standee",
    name: "Standee Ad Hero",
    file: "v1_standee.html",
    duration: 10.0,
    fps: 30,
    width: 1920,
    height: 1080,
    maxBudgetMb: 3.0,
    aliases: ["hero", "v1_standee"],
  },
  {
    id: "v2_tablet",
    name: "Tablet Kiosk & Secure Exit",
    file: "v2_tablet.html",
    duration: 8.0,
    fps: 30,
    width: 1920,
    height: 1080,
    maxBudgetMb: 2.0,
    aliases: ["v2_tablet"],
  },
  {
    id: "v3_dashboard",
    name: "Dashboard to Screen Sync",
    file: "v3_dashboard.html",
    duration: 10.0,
    fps: 30,
    width: 1920,
    height: 1080,
    maxBudgetMb: 2.0,
    aliases: ["v3_dashboard"],
  },
  {
    id: "v5_wall_of_screens",
    name: "Wall of Screens Showroom",
    file: "v5_wall_of_screens.html",
    duration: 8.0,
    fps: 30,
    width: 1920,
    height: 1080,
    maxBudgetMb: 2.0,
    aliases: ["v5_wall_of_screens"],
  },
];

async function renderScene(scene, browser) {
  console.log(`\n========================================`);
  console.log(`Starting render: ${scene.name} (${scene.width}x${scene.height}, ${scene.duration}s @ ${scene.fps}fps)`);
  console.log(`========================================`);

  const sceneFileUrl = `file://${path.join(scenesDir, scene.file).replace(/\\/g, "/")}`;
  const sceneTempDir = path.join(tempDir, scene.id);
  fs.mkdirSync(sceneTempDir, { recursive: true });

  const page = await browser.newPage({
    viewport: { width: scene.width, height: scene.height },
  });

  await page.goto(sceneFileUrl, { waitUntil: "networkidle" });

  const totalFrames = Math.round(scene.duration * scene.fps);
  console.log(`Capturing ${totalFrames} frames...`);

  const startTime = Date.now();
  for (let frame = 0; frame < totalFrames; frame++) {
    const t = frame / scene.fps;
    await page.evaluate((timestamp) => window.seek(timestamp), t);

    const frameFileName = path.join(sceneTempDir, `frame_${String(frame).padStart(5, "0")}.png`);
    await page.screenshot({ path: frameFileName, type: "png" });

    if (frame % 30 === 0 || frame === totalFrames - 1) {
      process.stdout.write(`  Frame ${frame + 1}/${totalFrames} (${Math.round(((frame + 1) / totalFrames) * 100)}%)\r`);
    }
  }

  const captureDuration = ((Date.now() - startTime) / 1000).toFixed(1);
  console.log(`\nFrames captured in ${captureDuration}s.`);
  await page.close();

  // Encode with ffmpeg
  const inputPattern = path.join(sceneTempDir, "frame_%05d.png");
  const primaryMp4 = path.join(outputDir, `${scene.id}.mp4`);
  const primaryWebm = path.join(outputDir, `${scene.id}.webm`);
  const posterJpg = path.join(outputDir, `${scene.id}_poster.jpg`);

  console.log(`Encoding MP4 (H.264 High Profile, faststart, no audio)...`);
  const mp4Cmd = `"${ffmpegPath}" -y -r ${scene.fps} -i "${inputPattern}" -c:v libx264 -profile:v high -level 4.1 -pix_fmt yuv420p -crf 26 -preset veryfast -movflags +faststart -an "${primaryMp4}"`;
  execSync(mp4Cmd, { stdio: "ignore" });

  console.log(`Encoding WebM (VP9, no audio)...`);
  const webmCmd = `"${ffmpegPath}" -y -r ${scene.fps} -i "${inputPattern}" -c:v libvpx-vp9 -b:v 0 -crf 32 -an "${primaryWebm}"`;
  execSync(webmCmd, { stdio: "ignore" });

  console.log(`Exporting representative poster JPG...`);
  const posterFrameNum = Math.min(scene.fps, totalFrames - 1);
  const sampleFrame = path.join(sceneTempDir, `frame_${String(posterFrameNum).padStart(5, "0")}.png`);
  const posterCmd = `"${ffmpegPath}" -y -i "${sampleFrame}" -q:v 2 "${posterJpg}"`;
  execSync(posterCmd, { stdio: "ignore" });

  for (const alias of scene.aliases) {
    if (alias !== scene.id) {
      fs.copyFileSync(primaryMp4, path.join(outputDir, `${alias}.mp4`));
      fs.copyFileSync(primaryWebm, path.join(outputDir, `${alias}.webm`));
      fs.copyFileSync(posterJpg, path.join(outputDir, `${alias}_poster.jpg`));
    }
  }

  fs.rmSync(sceneTempDir, { recursive: true, force: true });

  const probeRaw = execSync(
    `"${ffprobePath}" -v error -select_streams v:0 -show_entries stream=width,height,duration,codec_name -show_entries format=size -of json "${primaryMp4}"`
  ).toString();
  const probeData = JSON.parse(probeRaw);

  const sizeBytes = parseInt(probeData.format.size, 10);
  const sizeMb = (sizeBytes / (1024 * 1024)).toFixed(2);
  const durationSec = parseFloat(probeData.streams[0].duration).toFixed(1);
  const codec = probeData.streams[0].codec_name;
  const resolution = `${probeData.streams[0].width}x${probeData.streams[0].height}`;

  return {
    id: scene.id,
    name: scene.name,
    resolution,
    duration: `${durationSec}s`,
    codec,
    sizeMb: `${sizeMb} MB`,
    budgetMb: `${scene.maxBudgetMb} MB`,
    passedBudget: parseFloat(sizeMb) <= scene.maxBudgetMb,
  };
}

async function run() {
  console.log("Launching Headless Chromium for Video Rendering...");
  const browser = await chromium.launch();

  const report = [];

  for (const scene of scenes) {
    const result = await renderScene(scene, browser);
    report.push(result);
  }

  await browser.close();

  console.log(`\n========================================================================`);
  console.log(`                     VIDEO ENCODING VERIFICATION TABLE                 `);
  console.log(`========================================================================`);
  console.table(report);

  fs.writeFileSync(
    path.join(outputDir, "video_report.json"),
    JSON.stringify(report, null, 2)
  );

  console.log(`\nAll videos generated and placed in ${outputDir}`);
}

run().catch((err) => {
  console.error("Render failed:", err);
  process.exit(1);
});
