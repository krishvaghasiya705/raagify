// Simple test to verify bot can connect and basic functionality works
import { Client, GatewayIntentBits } from "discord.js";
import dotenv from "dotenv";

dotenv.config();

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildVoiceStates,
  ],
});

client.once("ready", () => {
  console.log("✅ Bot connected successfully!");
  console.log(`🤖 Logged in as ${client.user.tag}`);
  console.log(`🌐 Bot is in ${client.guilds.cache.size} servers`);
  
  // List servers
  client.guilds.cache.forEach(guild => {
    console.log(`   - ${guild.name} (${guild.id})`);
  });
  
  console.log("\n🎯 Bot is ready to receive /play commands!");
  console.log("💡 Test with: /play never gonna give you up");
  
  // Don't disconnect, keep running for testing
});

client.on("error", (error) => {
  console.error("❌ Bot error:", error);
});

client.login(process.env.TOKEN);