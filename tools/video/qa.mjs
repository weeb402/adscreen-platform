import ffmpegInstaller from "@ffmpeg-installer/ffmpeg";
import ffprobeInstaller from "@ffprobe-installer/ffprobe";
import { execSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const ffmpegPath = ffmpegInstaller.path;
const ffprobePath = ffprobeInstaller.path;
const videoDir = path.resolve("d:/Add APK/apps/landing/public/video");

const targets = [
  { id: "hero", file: "hero.mp4", maxBudgetMb: 3.0 },
  { id: "v1_standee", file: "v1_standee.mp4", maxBudgetMb: 3.0 },
  { id: "v2_tablet", file: "v2_tablet.mp4", maxBudgetMb: 2.0 },
  { id: "v3_dashboard", file: "v3_dashboard.mp4", maxBudgetMb: 2.0 },
  { id: "v5_wall_of_screens", file: "v5_wall_of_screens.mp4", maxBudgetMb: 2.0 },
];

function analyzeVideo(target) {
  const filePath = path.join(videoDir, target.file);
  if (!fs.existsSync(filePath)) {
    return {
      file: target.file,
      status: "MISSING",
      error: "File not found",
    };
  }

  // 1. ffprobe metadata
  const probeRaw = execSync(
    `"${ffprobePath}" -v error -select_streams v:0 -show_entries stream=width,height,duration,codec_name -show_entries format=size -of json "${filePath}"`
  ).toString();
  const probeData = JSON.parse(probeRaw);

  const stream = probeData.streams[0];
  const sizeBytes = parseInt(probeData.format.size, 10);
  const sizeMb = (sizeBytes / (1024 * 1024)).toFixed(2);
  const durationSec = parseFloat(stream.duration);
  const resolution = `${stream.width}x${stream.height}`;
  const codec = stream.codec_name;

  // 2. Extract grayscale frames sampled at 2 fps (every 0.5s), downscaled to 160x90
  const width = 160;
  const height = 90;
  const frameSize = width * height;

  const rawBuffer = execSync(
    `"${ffmpegPath}" -v error -i "${filePath}" -vf "fps=2,scale=${width}:${height}" -pix_fmt gray -f rawvideo -`
  );

  const numFrames = Math.floor(rawBuffer.length / frameSize);
  const frames = [];
  const frameLuminances = [];

  for (let i = 0; i < numFrames; i++) {
    const frameData = rawBuffer.subarray(i * frameSize, (i + 1) * frameSize);
    frames.push(frameData);

    let sum = 0;
    for (let j = 0; j < frameSize; j++) {
      sum += frameData[j];
    }
    frameLuminances.push(sum / frameSize);
  }

  // Check 1: Average luminance and black frames
  const meanLuminance =
    frameLuminances.reduce((a, b) => a + b, 0) / frameLuminances.length;
  const framesAbove90 = frameLuminances.filter((y) => y >= 90).length;
  const pctAbove90 = ((framesAbove90 / frameLuminances.length) * 100).toFixed(1);
  const blackFrames = frameLuminances.filter((y) => y < 20).length;

  // Check 2: Motion check (frame-to-frame difference every 0.5s > 2.0)
  const diffs = [];
  for (let i = 0; i < frames.length - 1; i++) {
    let diffSum = 0;
    const fA = frames[i];
    const fB = frames[i + 1];
    for (let j = 0; j < frameSize; j++) {
      diffSum += Math.abs(fB[j] - fA[j]);
    }
    diffs.push(diffSum / frameSize);
  }

  const activePairs = diffs.filter((d) => d > 2.0).length;
  const activePct = ((activePairs / diffs.length) * 100).toFixed(1);
  const avgMotionDiff = (
    diffs.reduce((a, b) => a + b, 0) / (diffs.length || 1)
  ).toFixed(2);

  // Check 3: Loop seam (difference between last frame and first frame < 3.0)
  let loopDiffSum = 0;
  const firstFrame = frames[0];
  const lastFrame = frames[frames.length - 1];
  for (let j = 0; j < frameSize; j++) {
    loopDiffSum += Math.abs(lastFrame[j] - firstFrame[j]);
  }
  const loopSeamDiff = (loopDiffSum / frameSize).toFixed(2);

  // Verification results
  const passLuminance = parseFloat(pctAbove90) >= 80;
  const passBlackFrames = blackFrames === 0;
  const passMotion = parseFloat(activePct) >= 90;
  const passLoopSeam = parseFloat(loopSeamDiff) < 3.0;
  const passBudget = parseFloat(sizeMb) <= target.maxBudgetMb;

  const passedAll =
    passLuminance &&
    passBlackFrames &&
    passMotion &&
    passLoopSeam &&
    passBudget;

  return {
    file: target.file,
    duration: `${durationSec.toFixed(1)}s`,
    resolution,
    size: `${sizeMb} MB (Budget: ${target.maxBudgetMb}MB)`,
    meanY: meanLuminance.toFixed(1),
    pctY90: `${pctAbove90}%`,
    blackFrames,
    motionPct: `${activePct}% (>2.0)`,
    loopSeam: loopSeamDiff,
    status: passedAll ? "PASS" : "FAIL",
    checks: {
      budget: passBudget,
      luminance: passLuminance,
      noBlack: passBlackFrames,
      motion: passMotion,
      loopSeam: passLoopSeam,
    },
  };
}

console.log("==========================================================================");
console.log("                   AUTOMATED VIDEO QUALITY & QA CHECK                     ");
console.log("==========================================================================");

const results = targets.map(analyzeVideo);
console.table(
  results.map((r) => ({
    File: r.file,
    Duration: r.duration,
    Size: r.size,
    "Mean Y (0-255)": r.meanY,
    "% Frames Y>=90": r.pctY90,
    "Black Frames": r.blackFrames,
    "Motion Active %": r.motionPct,
    "Loop Seam Diff": r.loopSeam,
    Status: r.status,
  }))
);

const allPassed = results.every((r) => r.status === "PASS");
if (!allPassed) {
  console.log("\nSome video QA checks failed. Details:", JSON.stringify(results, null, 2));
} else {
  console.log("\nAll videos PASSED automated quality, motion, loop seam, and luminance checks!");
}
