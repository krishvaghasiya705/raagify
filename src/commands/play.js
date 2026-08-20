import {
  joinVoiceChannel,
  createAudioPlayer,
  createAudioResource,
  AudioPlayerStatus,
  StreamType,
  entersState,
  VoiceConnectionStatus,
} from "@discordjs/voice";
import play from "play-dl";
import ytdlExec from "yt-dlp-exec";
import https from "https";
import http from "http";
import { queue } from "../player/queue.js";
import { exec, spawn } from "child_process";
import { promisify } from "util";
import { createMusicPanel, updateMusicPanel } from "../player/musicPanel.js";
import { rateLimiter } from "../utils/rateLimiter.js";
import { existsSync } from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = fileURLToPath(new URL(".", import.meta.url));
const projectRoot = path.join(__dirname, "..", "..");

const execAsync = promisify(exec);

const defaultUserAgent = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36';

async function getDirectStreamUrl(videoUrl) {
  await rateLimiter.waitIfNeeded();
  const cookiePath = getCookieFilePath();
  const clients = ["android_vr", "ios", "mweb", "android"];
  const methods = [
    { name: "chrome user-agent", options: { userAgent: defaultUserAgent } },
    ...clients.map(c => ({ name: `client ${c}`, options: { userAgent: defaultUserAgent, extractorArgs: `youtube:player_client=${c}` } })),
    ...(cookiePath ? [{ name: `cookie file`, options: { cookies: cookiePath } }] : []),
    { name: "default", options: {} }
  ];

  for (const method of methods) {
    try {
      console.log(`Getting direct stream URL via yt-dlp-exec (${method.name})...`);
      const streamUrl = await ytdlExec(videoUrl, {
        getUrl: true,
        noWarnings: true,
        noPlaylist: true,
        ...method.options,
      });
      if (streamUrl && streamUrl.trim().startsWith("http")) {
        console.log(`✅ Got direct stream URL via yt-dlp-exec (${method.name})`);
        return streamUrl.trim().split("\n")[0];
      }
    } catch (error) {
      console.error(`yt-dlp-exec (${method.name}) getDirectStreamUrl failed:`, error.message);
    }
  }
  throw new Error("All streaming methods failed");
}

/** Pick first existing cookie file */
function getCookieFilePath() {
  const candidates = [
    path.join(projectRoot, "youtube-cookies.txt"),
    path.join(projectRoot, "cookies (1).txt"),
    "youtube-cookies.txt",
    "cookies (1).txt",
  ];
  for (const p of candidates) {
    if (existsSync(p)) return p;
  }
  return null;
}

/** Play using yt-dlp stdout stream */
async function tryYtDlpStdoutStream(guildId, song) {
  const serverQueue = queue.get(guildId);
  if (!serverQueue) throw new Error("No server queue");

  let videoUrl = song.url || (song.videoId ? `https://www.youtube.com/watch?v=${song.videoId}` : null);
  if (!videoUrl) throw new Error("No valid URL or video ID");

  await rateLimiter.waitIfNeeded();

  const cookiePath = getCookieFilePath();
  const clients = ["android_vr", "ios", "mweb", "android"];
  const methods = [
    { name: "chrome user-agent", options: { userAgent: defaultUserAgent } },
    ...clients.map(c => ({ name: `client ${c}`, options: { userAgent: defaultUserAgent, extractorArgs: `youtube:player_client=${c}` } })),
    ...(cookiePath ? [{ name: `cookie file (${path.basename(cookiePath)})`, options: { cookies: cookiePath } }] : []),
    { name: "default options", options: {} }
  ];

  let lastErr = null;

  for (const method of methods) {
    try {
      console.log(`🔄 Trying yt-dlp-exec stdout stream (${method.name}) for:`, song.title);

      const child = ytdlExec.exec(videoUrl, {
        output: "-",
        noWarnings: true,
        noPlaylist: true,
        ...method.options,
      }, {
        stdio: ["ignore", "pipe", "pipe"],
        windowsHide: true,
      });

      const stdout = child.stdout;
      if (!stdout) throw new Error("No stdout stream returned from yt-dlp-exec");

      let errorMsg = "";
      child.stderr?.on("data", (chunk) => {
        const msg = chunk.toString().trim();
        if (msg && !msg.includes("WARNING")) {
          errorMsg += msg + " ";
          console.error("[yt-dlp]", msg);
        }
      });

      await new Promise((resolve, reject) => {
        let resolved = false;
        const timeout = setTimeout(() => {
          if (resolved) return;
          resolved = true;
          try { child.kill(); } catch (_) {}
          reject(new Error("yt-dlp stdout stream timeout"));
        }, 15000);

        stdout.once("data", () => {
          if (resolved) return;
          resolved = true;
          clearTimeout(timeout);
          resolve();
        });

        child.once("error", (err) => {
          if (resolved) return;
          resolved = true;
          clearTimeout(timeout);
          reject(err);
        });

        child.once("close", (code) => {
          if (code !== 0 && code !== null && !resolved) {
            resolved = true;
            clearTimeout(timeout);
            try { child.kill(); } catch (_) {}
            reject(new Error(errorMsg || `yt-dlp exit ${code}`));
          }
        });
      });

      serverQueue._ytdlpProcess = child;
      serverQueue.fallbackInProgress = true;
      const resource = createAudioResource(stdout, {
        inputType: StreamType.Arbitrary,
        inlineVolume: true,
      });

      serverQueue.player.removeAllListeners();
      let songStartTime = Date.now();

      serverQueue.player.on(AudioPlayerStatus.Idle, () => {
        if (serverQueue._ytdlpProcess === child) {
          try { child.kill(); } catch (_) {}
          serverQueue._ytdlpProcess = null;
        }
        console.log(`Song played for ${Date.now() - songStartTime}ms`);
        serverQueue.fallbackInProgress = false;
        playNext(guildId);
      });

      serverQueue.player.on("error", (err) => {
        console.error("Player error:", err);
        try { child.kill(); } catch (_) {}
        serverQueue.fallbackInProgress = false;
        playNext(guildId);
      });

      serverQueue.player.on(AudioPlayerStatus.Playing, () => {
        console.log(`🎵 Now playing (yt-dlp stdout ${method.name})`);
        serverQueue.fallbackInProgress = false;
      });

      serverQueue.player.play(resource);
      return;
    } catch (err) {
      lastErr = err;
      console.error(`yt-dlp-exec (${method.name}) failed:`, err.message);
    }
  }

  throw lastErr || new Error("All yt-dlp-exec stdout stream attempts failed");
}

async function searchWithYtDlp(query) {
  try {
    console.log('Searching with yt-dlp (browser cookies):', query);
    const { stdout } = await execAsync(
      `yt-dlp --dump-json --no-warnings --cookies-from-browser chrome "ytsearch1:${query}"`
    );
    const data = JSON.parse(stdout.trim().split('\n')[0]);
    
    return {
      title: data.title,
      url: data.webpage_url,
      videoId: data.id,
      duration: data.duration,
      thumbnail: data.thumbnail || `https://i.ytimg.com/vi/${data.id}/hqdefault.jpg`,
      author: data.uploader || data.channel || "Unknown"
    };
  } catch (error) {
    console.error('yt-dlp search with browser cookies failed:', error.message);
    
    // Try with cookie file
    try {
      console.log('Trying yt-dlp search with cookie file...');
      const { stdout } = await execAsync(
        `yt-dlp --dump-json --no-warnings --cookies "youtube-cookies.txt" "ytsearch1:${query}"`
      );
      const data = JSON.parse(stdout.trim().split('\n')[0]);
      
      return {
        title: data.title,
        url: data.webpage_url,
        videoId: data.id,
        duration: data.duration,
        thumbnail: data.thumbnail || `https://i.ytimg.com/vi/${data.id}/hqdefault.jpg`,
        author: data.uploader || data.channel || "Unknown"
      };
    } catch (cookieError) {
      console.error('Cookie file search failed:', cookieError.message);
      
      // Try without cookies as final fallback
      try {
        console.log('Retrying yt-dlp search without cookies...');
        const { stdout } = await execAsync(
          `yt-dlp --dump-json --no-warnings "ytsearch1:${query}"`
        );
        const data = JSON.parse(stdout.trim().split('\n')[0]);
        
        return {
          title: data.title,
          url: data.webpage_url,
          videoId: data.id,
          duration: data.duration,
          thumbnail: data.thumbnail || `https://i.ytimg.com/vi/${data.id}/hqdefault.jpg`,
          author: data.uploader || data.channel || "Unknown"
        };
      } catch (fallbackError) {
        console.error('All yt-dlp search methods failed:', fallbackError.message);
        throw fallbackError;
      }
    }
  }
}

function formatDuration(seconds) {
  if (!seconds) return "Unknown";
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${mins}m ${secs}s`;
}

export async function playSong(interaction, query) {
  await interaction.deferReply({ flags: 64 }); // 64 is the ephemeral flag

  const voiceChannel = interaction.member.voice.channel;
  if (!voiceChannel)
    return interaction.editReply("🎧 Join a voice channel first!");

  const me = interaction.guild.members.me ?? (await interaction.guild.members.fetchMe().catch(() => null));
  if (me) {
    const perms = voiceChannel.permissionsFor(me);
    if (!perms?.has("Connect")) {
      return interaction.editReply("❌ I don't have **Connect** permission in that voice channel. Please allow me to join.");
    }
    if (!perms?.has("Speak")) {
      return interaction.editReply("❌ I don't have **Speak** permission in that voice channel. I need it to play audio.");
    }
  }

  let song;

  try {
    if (query.includes("youtube") || query.includes("youtu.be")) {
      let videoId;
      if (query.includes("youtube.com")) {
        const url = new URL(query);
        videoId = url.searchParams.get("v");
      } else {
        videoId = query.split("youtu.be/")[1]?.split("?")[0];
      }

      if (!videoId) throw new Error("Could not extract video ID from URL");

      const videoUrl = `https://www.youtube.com/watch?v=${videoId}`;
      
      try {
        const info = await play.video_info(videoUrl);
        song = {
          title: info.video_details.title,
          url: videoUrl,
          videoId: videoId,
          duration: info.video_details.durationInSec,
          thumbnail: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
          requestedBy: interaction.user.id,
          author: info.video_details.channel?.name || "Unknown",
        };
      } catch (e) {
        song = {
          title: "YouTube Video",
          url: videoUrl,
          videoId: videoId,
          duration: 0,
          thumbnail: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
          requestedBy: interaction.user.id,
          author: "Unknown",
        };
      }

      console.log("Video info fetched:", { title: song.title, videoId });
    } else {
      // Try play-dl search first
      let searchResult = null;
      try {
        const search = await play.search(query, { limit: 1 });
        if (search && search.length > 0) {
          searchResult = search[0];
        }
      } catch (error) {
        console.error('play-dl search failed:', error.message);
        console.log('Falling back to yt-dlp search...');
      }

      // If play-dl failed or returned no results, use yt-dlp
      if (!searchResult) {
        try {
          const ytdlpResult = await searchWithYtDlp(query);
          song = {
            title: ytdlpResult.title,
            url: ytdlpResult.url,
            videoId: ytdlpResult.videoId,
            duration: ytdlpResult.duration,
            thumbnail: ytdlpResult.thumbnail,
            requestedBy: interaction.user.id,
            author: ytdlpResult.author,
          };
          console.log("yt-dlp search result:", {
            title: song.title,
            url: song.url,
            videoId: song.videoId,
          });
        } catch (ytdlpError) {
          console.error('Both search methods failed');
          return interaction.editReply("❌ Couldn't find that song. Try a different search term or YouTube URL.");
        }
      } else {
        // Use play-dl result
        const video = searchResult;
        let videoId = video.id || video.videoId || video.video_id;
        let videoUrl = video.url || video.link || video.video_url;

        if (!videoUrl && videoId) {
          videoUrl = `https://www.youtube.com/watch?v=${videoId}`;
        }

        if (!videoUrl) {
          console.error("Search result structure:", {
            keys: Object.keys(video),
            video: video,
          });
          return interaction.editReply("❌ Couldn't find that song. Try a different search term.");
        }

        if (!videoId && videoUrl) {
          const urlMatch = videoUrl.match(
            /(?:youtube\.com\/watch\?v=|youtu\.be\/)([^&\s]+)/
          );
          if (urlMatch) {
            videoId = urlMatch[1];
          }
        }

        song = {
          title: video.title,
          url: videoUrl,
          videoId: videoId,
          duration: video.durationInSec,
          thumbnail:
            video.thumbnails?.[0]?.url ||
            `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
          requestedBy: interaction.user.id,
          author: video.channel?.name || "Unknown",
        };

        console.log("play-dl search result:", {
          title: song.title,
          url: song.url,
          videoId: song.videoId,
        });
      }
    }
  } catch (err) {
    console.error("❌ Search error:", err);
    return interaction.editReply("❌ Couldn't find that song. Try a different search term or check the YouTube URL.");
  }

  let serverQueue = queue.get(interaction.guild.id);

  if (!serverQueue) {
    const player = createAudioPlayer();

    const connection = joinVoiceChannel({
      channelId: voiceChannel.id,
      guildId: interaction.guild.id,
      adapterCreator: interaction.guild.voiceAdapterCreator,
      selfDeaf: true,
      selfMute: false,
      debug: true,
    });

    serverQueue = {
      connection,
      player,
      songs: [],
      current: null,
      interaction: interaction, // Store interaction for panel updates
      textChannel: interaction.channel, // Store text channel for messages
      messages: [], // Store bot messages for cleanup
      lastPanelMessage: null // Store the last music panel message
    };

    queue.set(interaction.guild.id, serverQueue);
    
    // Subscribe player to connection
    const subscription = connection.subscribe(player);
    
    if (!subscription) {
      console.error('❌ Failed to subscribe player to connection');
      connection.destroy();
      queue.delete(interaction.guild.id);
      return interaction.editReply("❌ Voice connection failed");
    }
    
    console.log('✅ Joined voice channel:', voiceChannel.name, '| Player subscribed');

    connection.on("stateChange", (oldState, newState) => {
      // Helps debug cases where the voice connection never reaches `Ready`.
      console.log(
        `🔌 Voice state: ${oldState.status} -> ${newState.status}`
      );
    });
    connection.on("error", (err) => {
      console.error("❌ Voice connection error:", err);
    });
    connection.on("debug", (message) => {
      console.log(`🧩 Voice debug: ${message}`);
    });

    // Wait until the connection is fully ready before trying to play audio.
    // Without this, you can get "connected but silent" behavior.
    try {
      // Allow up to 30 seconds for voice negotiation and UDP socket ready
      await entersState(connection, VoiceConnectionStatus.Ready, 30_000);
      console.log('✅ Voice connection is Ready');
    } catch (e) {
      console.error('❌ Voice connection did not become Ready in time:', e?.message || e);
      console.error('Current voice state:', connection.state?.status);

      try {
        await interaction.editReply(
          '❌ Could not establish voice connection with Discord servers in time. ' +
            'Please check your network connection or try joining the voice channel again.'
        );
      } catch (_) {}

      connection.destroy();
      queue.delete(interaction.guild.id);
      return;
    }

    player.on(AudioPlayerStatus.Idle, () => {
      playNext(interaction.guild.id);
    });
    
    player.on(AudioPlayerStatus.Playing, () => {
      console.log('🎵 Player status: Playing');
    });
    
    player.on(AudioPlayerStatus.Paused, () => {
      console.log('⏸️ Player status: Paused');
    });
  } else {
    // Update interaction reference for existing queue
    serverQueue.interaction = interaction;
  }

  serverQueue.songs.push(song);

  // Store the reply message for cleanup
  const replyMessage = !serverQueue.current 
    ? await interaction.editReply(`🎵 Playing: **${song.title}**`)
    : await interaction.editReply(`➕ Added to queue: **${song.title}**`);
  
  // Store the message for cleanup
  if (serverQueue.messages) {
    serverQueue.messages.push(replyMessage);
  }

  if (!serverQueue.current) {
    playNext(interaction.guild.id);
  } else {
    // Update music panel with new queue length
    const trackInfo = {
      title: serverQueue.current.title,
      duration: formatDuration(serverQueue.current.duration),
      author: serverQueue.current.author,
    };
    await updateMusicPanel(interaction, trackInfo, serverQueue.songs.length + 1, serverQueue.textChannel);
  }
}

async function tryPlayDlStreaming(guildId, song) {
  try {
    console.log('🔄 Trying play-dl streaming for:', song.title);
    const serverQueue = queue.get(guildId);
    if (!serverQueue) {
      console.log('No server queue found');
      return;
    }

    serverQueue.fallbackInProgress = true;

    let videoUrl = song.url;
    if (!videoUrl && song.videoId) {
      videoUrl = `https://www.youtube.com/watch?v=${song.videoId}`;
    }

    console.log('Getting stream for:', videoUrl);

    try {
      // Use play-dl to get stream
      const stream = await play.stream(videoUrl);
      
      if (!stream || !stream.stream) {
        throw new Error('No stream returned from play-dl');
      }

      console.log('✅ play-dl stream created');

      const resource = createAudioResource(stream.stream, {
        inputType: StreamType.Arbitrary,
        inlineVolume: true,
      });

      serverQueue.player.removeAllListeners();

      let songStartTime = Date.now();

      serverQueue.player.on(AudioPlayerStatus.Idle, () => {
        const duration = Date.now() - songStartTime;
        console.log(`Song played for ${duration}ms`);
        serverQueue.fallbackInProgress = false;
        playNext(guildId);
      });

      serverQueue.player.on("error", (error) => {
        console.error("Player error:", error);
        serverQueue.fallbackInProgress = false;
        playNext(guildId);
      });
      
      serverQueue.player.on(AudioPlayerStatus.Playing, () => {
        console.log("🎵 Now playing");
        serverQueue.fallbackInProgress = false;
      });

      serverQueue.player.play(resource);
      
    } catch (playDlError) {
      console.error('play-dl streaming failed:', playDlError.message);
      serverQueue.fallbackInProgress = false;
      throw playDlError; // Let caller try yt-dlp fallback
    }
    
  } catch (error) {
    console.error("Streaming failed:", error.message);
    const serverQueue = queue.get(guildId);
    if (serverQueue) {
      serverQueue.fallbackInProgress = false;
    }
    throw error; // Let caller try yt-dlp fallback
  }
}

/** Play using yt-dlp direct stream URL (fallback when play-dl fails) */
async function tryDirectYtDlpStream(guildId, song) {
  const serverQueue = queue.get(guildId);
  if (!serverQueue) throw new Error("No server queue");

  let videoUrl = song.url || (song.videoId ? `https://www.youtube.com/watch?v=${song.videoId}` : null);
  if (!videoUrl) throw new Error("No valid URL or video ID");

  console.log("🔄 Trying yt-dlp direct stream for:", song.title);
  const streamUrl = await getDirectStreamUrl(videoUrl);

  const stream = await new Promise((resolve, reject) => {
    const protocol = streamUrl.startsWith("https") ? https : http;
    const req = protocol.get(streamUrl, {
      headers: { "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36" },
    }, (res) => {
      if (res.statusCode !== 200) {
        reject(new Error(`HTTP ${res.statusCode}`));
        return;
      }
      resolve(res);
    });
    req.on("error", reject);
    req.setTimeout(15000, () => {
      req.destroy();
      reject(new Error("Stream timeout"));
    });
  });

  serverQueue.fallbackInProgress = true;
  const resource = createAudioResource(stream, {
    inputType: StreamType.Arbitrary,
    inlineVolume: true,
  });

  serverQueue.player.removeAllListeners();
  let songStartTime = Date.now();

  serverQueue.player.on(AudioPlayerStatus.Idle, () => {
    console.log(`Song played for ${Date.now() - songStartTime}ms`);
    serverQueue.fallbackInProgress = false;
    playNext(guildId);
  });
  serverQueue.player.on("error", (err) => {
    console.error("Player error:", err);
    serverQueue.fallbackInProgress = false;
    playNext(guildId);
  });
  serverQueue.player.on(AudioPlayerStatus.Playing, () => {
    console.log("🎵 Now playing (yt-dlp stream)");
    serverQueue.fallbackInProgress = false;
  });

  serverQueue.player.play(resource);
}

async function tryDirectYtDlpStreamWithCookies(guildId, song) {
  try {
    await tryDirectYtDlpStream(guildId, song);
  } catch (error) {
    console.error("yt-dlp stream failed:", error.message);
    throw error;
  }
}

async function tryPlayDlFallback(guildId, song) {
  console.log('⚠️ Trying direct yt-dlp streaming...');
  await tryDirectYtDlpStream(guildId, song);
}

async function trySoundCloudFallback(guildId, song) {
  const serverQueue = queue.get(guildId);
  if (!serverQueue) throw new Error("No server queue");

  // Clean title for SoundCloud search (removes | ft. feat (remix) etc.)
  const cleanTitle = song.title
    .split('|')[0]
    .split('-')[0]
    .replace(/ft\..*/i, '')
    .replace(/feat\..*/i, '')
    .replace(/\(.*?\)/g, '')
    .replace(/\[.*?\]/g, '')
    .trim() || song.title;

  console.log(`🔄 Trying SoundCloud fallback stream for: "${song.title}" (query: "${cleanTitle}")`);
  try {
    const clientId = await play.getFreeClientID();
    if (clientId) {
      await play.setToken({ soundcloud: { client_id: clientId } });
    }
  } catch (_) {}

  const queries = [cleanTitle, song.title];
  let searchResults = [];

  for (const q of queries) {
    try {
      searchResults = await play.search(q, {
        source: { soundcloud: "tracks" },
        limit: 1,
      });
      if (searchResults && searchResults.length > 0) break;
    } catch (_) {}
  }

  if (!searchResults || searchResults.length === 0) {
    throw new Error("No SoundCloud track found");
  }

  const track = searchResults[0];
  console.log("✅ Found SoundCloud fallback track:", track.title || cleanTitle, track.url);

  const streamInfo = await play.stream(track.url);
  const resource = createAudioResource(streamInfo.stream, {
    inputType: streamInfo.type,
    inlineVolume: true,
  });

  serverQueue.player.removeAllListeners();
  let songStartTime = Date.now();

  serverQueue.player.on(AudioPlayerStatus.Idle, () => {
    console.log(`Song played for ${Date.now() - songStartTime}ms (SoundCloud fallback)`);
    serverQueue.fallbackInProgress = false;
    playNext(guildId);
  });

  serverQueue.player.on("error", (err) => {
    console.error("SoundCloud Player error:", err);
    serverQueue.fallbackInProgress = false;
    playNext(guildId);
  });

  serverQueue.player.on(AudioPlayerStatus.Playing, () => {
    console.log("🎵 Now playing (SoundCloud fallback)");
    serverQueue.fallbackInProgress = false;
  });

  serverQueue.player.play(resource);
}

async function playNext(guildId) {
  try {
    const serverQueue = queue.get(guildId);
    if (!serverQueue) {
      console.log("No server queue found for guild:", guildId);
      return;
    }

    // Check if fallback is in progress
    if (serverQueue.fallbackInProgress) {
      console.log("Fallback in progress, skipping playNext call");
      return;
    }

    if (serverQueue.player.state.status === AudioPlayerStatus.Playing) {
      console.log("Player is already playing, waiting...");
      return;
    }

    const song = serverQueue.songs.shift();
    if (!song) {
      const hadFailedSong = serverQueue.current != null;
      if (hadFailedSong) {
        // Playback failed for the only song — stay in channel so user can try another
        console.log("No more songs in queue (last song failed). Staying in voice channel.");
        if (serverQueue.textChannel) {
          try {
            await serverQueue.textChannel.send(`❌ Couldn't play **${serverQueue.current.title}**. I'm still here — use \`/play\` to try another song!`);
          } catch (e) {
            console.log("Couldn't send message:", e.message);
          }
        }
        serverQueue.current = null;
        return;
      }
      // Queue finished normally — disconnect
      console.log("No more songs in queue, disconnecting...");
      if (serverQueue.textChannel) {
        try {
          await serverQueue.textChannel.send("🎵 Queue finished! Thanks for listening!");
        } catch (e) {
          console.log("Couldn't send disconnect message:", e.message);
        }
      }
      if (serverQueue.connection) {
        serverQueue.connection.destroy();
      }
      queue.delete(guildId);
      return;
    }

    console.log("Attempting to play song:", song.title);
    serverQueue.current = song;

    // Create/Update Music Panel - with error handling
    const trackInfo = {
      title: song.title,
      duration: formatDuration(song.duration),
      author: song.author,
    };
    
    if (serverQueue.interaction) {
      try {
        console.log("Attempting to create music panel...");
        const panelMessage = await createMusicPanel(serverQueue.interaction, trackInfo, serverQueue.songs.length, serverQueue.textChannel);
        if (panelMessage) {
          console.log("✅ Music panel created successfully");
          // Store the panel message for cleanup
          if (serverQueue.messages) {
            serverQueue.messages.push(panelMessage);
          }
          serverQueue.lastPanelMessage = panelMessage;
        } else {
          console.log("❌ Music panel creation returned null");
        }
      } catch (panelError) {
        console.error("❌ Error creating music panel:", panelError.message);
        // Continue without panel if there's a permission error
      }
    }

    try {
      let videoUrl = song.url;
      if (!videoUrl && song.videoId) {
        videoUrl = `https://www.youtube.com/watch?v=${song.videoId}`;
      }

      if (!videoUrl) {
        throw new Error("No valid URL or video ID available");
      }

      console.log("Creating stream for:", videoUrl);

      // Try play-dl first, then yt-dlp stdout, then SoundCloud fallback, then yt-dlp direct stream
      let played = false;
      try {
        console.log('🔄 Using play-dl streaming method...');
        await tryPlayDlStreaming(guildId, song);
        played = true;
      } catch (playDlError) {
        console.error('play-dl failed, trying yt-dlp...', playDlError.message);
        try {
          await tryYtDlpStdoutStream(guildId, song);
          played = true;
        } catch (stdoutErr) {
          console.error('yt-dlp stdout failed, trying SoundCloud fallback...', stdoutErr.message);
          try {
            await trySoundCloudFallback(guildId, song);
            played = true;
          } catch (scErr) {
            console.error('SoundCloud fallback failed, trying direct URL...', scErr.message);
            try {
              await tryDirectYtDlpStream(guildId, song);
              played = true;
            } catch (urlErr) {
              console.error('yt-dlp direct URL also failed:', urlErr.message);
            }
          }
        }
      }

      if (played) return;

    } catch (error) {
      console.error("Error playing song:", error);
    }

    // Both play-dl and yt-dlp failed (or other error)
    if (serverQueue.textChannel) {
      try {
        await serverQueue.textChannel.send(`❌ Couldn't play **${song.title}**. Skipping...`);
      } catch (e) {
        console.log("Couldn't send error message:", e.message);
      }
    }
    setTimeout(() => playNext(guildId), 500);
  } catch (error) {
    console.error("Fatal error in playNext:", error);
    const serverQueue = queue.get(guildId);
    if (serverQueue) {
      // Send error message to user
      if (serverQueue.textChannel) {
        try {
          await serverQueue.textChannel.send("❌ Something went wrong with playback. Bot disconnected.");
        } catch (e) {
          console.log("Couldn't send fatal error message:", e.message);
        }
      }
      
      if (serverQueue.connection && typeof serverQueue.connection.destroy === 'function') {
        try {
          serverQueue.connection.destroy();
        } catch (destroyError) {
          console.error("Error destroying connection:", destroyError);
        }
      }
      queue.delete(guildId);
    }
  }
}