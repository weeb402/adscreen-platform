import ffmpeg from "@ffmpeg-installer/ffmpeg";
import ffprobe from "@ffprobe-installer/ffprobe";
import { execSync } from "node:child_process";

console.log("FFmpeg path:", ffmpeg.path);
console.log("FFprobe path:", ffprobe.path);
console.log("FFmpeg version:", execSync(`"${ffmpeg.path}" -version`).toString().split("\n")[0]);
console.log("FFprobe version:", execSync(`"${ffprobe.path}" -version`).toString().split("\n")[0]);
