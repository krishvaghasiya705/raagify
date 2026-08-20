import { spawn } from "node:child_process";
import { createAudioPlayer, createAudioResource, AudioPlayerStatus, StreamType } from "@discordjs/voice";

const url = "https://www.youtube.com/watch?v=dQw4w9WgXcQ";

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

async function main() {
  console.log("Spawning yt-dlp to stdout...");
  const child = spawn(
    "yt-dlp",
    ["-f", "bestaudio", "--no-warnings", "--no-playlist", "-o", "-", url],
    { stdio: ["ignore", "pipe", "pipe"], windowsHide: true }
  );

  child.stderr.on("data", (d) => {
    const msg = d.toString().trim();
    if (msg) console.log("[yt-dlp]", msg);
  });

  const stdout = child.stdout;
  if (!stdout) throw new Error("No stdout from yt-dlp");

  console.log("Creating audio resource...");
  const resource = createAudioResource(stdout, {
    inputType: StreamType.Arbitrary,
    inlineVolume: false,
  });

  const player = createAudioPlayer();
  player.on(AudioPlayerStatus.Playing, () => console.log("AudioPlayerStatus: Playing"));
  player.on(AudioPlayerStatus.Idle, () => console.log("AudioPlayerStatus: Idle"));
  player.on("error", (e) => console.error("AudioPlayer error:", e));

  console.log("Starting playback...");
  player.play(resource);

  await sleep(8000);
  console.log("Stopping...");
  try { child.kill("SIGTERM"); } catch (_) {}
  process.exit(0);
}

main().catch((e) => {
  console.error("Debug audioplayer failed:", e);
  process.exit(1);
});

