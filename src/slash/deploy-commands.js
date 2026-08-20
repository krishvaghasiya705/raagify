import { REST, Routes } from "discord.js";
import dotenv from "dotenv";
import { commands } from "./commands.js";

dotenv.config();

const rest = new REST({ version: "10" }).setToken(process.env.TOKEN);

const CLIENT_ID = process.env.CLIENT_ID;

(async () => {
  try {
    console.log("⏳ Deploying Raagify slash commands globally...");

    // Deploy only global commands (works in any server)
    await rest.put(
      Routes.applicationCommands(CLIENT_ID),
      { body: commands.map(cmd => cmd.toJSON()) }
    );

    console.log("✅ Global slash commands deployed - bot will work in any server!");
  } catch (error) {
    console.error(error);
  }
})();
