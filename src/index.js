import { Client, GatewayIntentBits } from "discord.js";
import dotenv from "dotenv";
dotenv.config();
import play from "play-dl";

import { playSong } from "./commands/play.js";
import { pause } from "./commands/pause.js";
import { resume } from "./commands/resume.js";
import { next } from "./commands/next.js";
import { disconnect } from "./commands/disconnect.js";
import { seek } from "./player/controls.js";
import { loop } from "./commands/loop.js";
import { handleMusicPanelInteraction } from "./player/musicPanel.js";
import { existsSync } from "fs";
import { execSync } from "child_process";
import path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = path.join(__dirname, "..");

// Ensure yt-dlp binary is downloaded on cloud hosts if install scripts were blocked
try {
  const binPath = path.join(projectRoot, "node_modules", "yt-dlp-exec", "bin", "yt-dlp");
  const winBinPath = path.join(projectRoot, "node_modules", "yt-dlp-exec", "bin", "yt-dlp.exe");
  if (!existsSync(binPath) && !existsSync(winBinPath)) {
    console.log("⚡ Downloading yt-dlp binary for cloud host...");
    execSync("node node_modules/yt-dlp-exec/scripts/postinstall.js", { stdio: "inherit" });
  }
} catch (e) {
  console.log("yt-dlp check:", e.message);
}


const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildVoiceStates,
  ],
});

client.once("ready", () => {
  console.log("🎶 Raagify is ONLINE");
  console.log(`🤖 Logged in as ${client.user.tag}`);
});

client.on("error", (error) => {
  console.error("❌ Bot error:", error);
});

// Handle slash commands
client.on("interactionCreate", async (interaction) => {
  if (interaction.isChatInputCommand()) {
    try {
      const { commandName } = interaction;

      if (commandName === "play") {
        await playSong(interaction, interaction.options.getString("query"));
      }

      else if (commandName === "pause") {
        await interaction.reply({ content: "⏸ Paused", flags: 64 });
        pause(interaction);
      }

      else if (commandName === "resume") {
        await interaction.reply({ content: "▶️ Resumed", flags: 64 });
        resume(interaction);
      }

      else if (commandName === "next") {
        await interaction.reply({ content: "⏭ Skipped", flags: 64 });
        next(interaction);
      }

      else if (commandName === "disconnect") {
        await interaction.reply({ content: "👋 Disconnected", flags: 64 });
        disconnect(interaction);
      }

      else if (commandName === "seek") {
        const seconds = interaction.options.getInteger("seconds");
        await interaction.deferReply({ flags: 64 });
        await seek(interaction, seconds);
        await interaction.editReply(`⏩ Seeked ${seconds}s`);
      }

      else if (commandName === "loop") {
        const count = interaction.options.getInteger("count");
        await interaction.reply(`🔁 Loop set to ${count}`);
        loop(interaction, count);
      }
    } catch (err) {
      console.error("❌ Interaction Error:", err);

      if (!interaction.replied && !interaction.deferred) {
        await interaction.reply({ content: "❌ Internal error", flags: 64 }).catch(() => {});
      } else {
        await interaction.editReply("❌ Internal error").catch(() => {});
      }
    }
  }

  // Handle button interactions
  else if (interaction.isButton()) {
    if (interaction.customId.startsWith("music_")) {
      const playerFunctions = {
        pause,
        next,
        disconnect,
        loop,
        resume,
        // Add more functions as needed
        previous: () => {}, // Implement this
        shuffle: () => {},  // Implement this
        volumeUp: () => {}, // Implement this
        volumeDown: () => {}, // Implement this
        showQueue: () => {}, // Implement this
        toggleAutoplay: () => {} // Implement this
      };

      await handleMusicPanelInteraction(interaction);
    }
  }
});

console.log("🚀 Starting Raagify bot...");
client.login(process.env.TOKEN);