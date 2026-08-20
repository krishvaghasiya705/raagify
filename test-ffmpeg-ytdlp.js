import { exec, spawn } from "child_process";
import { promisify } from "util";

const execAsync = promisify(exec);

async function testFFmpegYtDlp() {
  console.log("🧪 Testing FFmpeg + yt-dlp method...");
  
  try {
    const videoUrl = "https://www.youtube.com/watch?v=dQw4w9WgXcQ";
    
    // Step 1: Get URL
    console.log("\n1. Getting stream URL from yt-dlp...");
    const { stdout } = await execAsync(`yt-dlp -f bestaudio --get-url --no-warnings "${videoUrl}"`);
    const streamUrl = stdout.trim().split('\n')[0];
    console.log("✅ Got URL:", streamUrl.substring(0, 80) + "...");
    
    // Step 2: Test with FFmpeg
    console.log("\n2. Testing FFmpeg streaming...");
    const ffmpeg = spawn('ffmpeg', [
      '-reconnect', '1',
      '-reconnect_streamed', '1',
      '-reconnect_delay_max', '5',
      '-user_agent', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
      '-headers', 'Referer: https://www.youtube.com/',
      '-i', streamUrl,
      '-loglevel', 'error',
      '-vn',
      '-f', 's16le',
      '-ar', '48000',
      '-ac', '2',
      'pipe:1'
    ]);
    
    let dataReceived = 0;
    let started = false;
    
    const ffmpegPromise = new Promise((resolve) => {
      const timeout = setTimeout(() => {
        ffmpeg.kill();
        resolve({ success: false, reason: 'timeout', data: dataReceived });
      }, 10000);
      
      ffmpeg.stdout.once('readable', () => {
        started = true;
        console.log("   ✅ FFmpeg started");
      });
      
      ffmpeg.stdout.on('data', (chunk) => {
        dataReceived += chunk.length;
        if (dataReceived > 200000) { // 200KB
          ffmpeg.kill();
          clearTimeout(timeout);
          resolve({ success: true, data: dataReceived });
        }
      });
      
      ffmpeg.stderr.on('data', (data) => {
        const msg = data.toString();
        if (msg.includes('403') || msg.includes('ERROR')) {
          ffmpeg.kill();
          clearTimeout(timeout);
          resolve({ success: false, reason: msg.trim(), data: dataReceived });
        }
      });
      
      ffmpeg.on('error', (err) => {
        clearTimeout(timeout);
        resolve({ success: false, reason: err.message, data: dataReceived });
      });
    });
    
    const result = await ffmpegPromise;
    
    if (result.success) {
      console.log(`   ✅ FFmpeg streaming works! Received ${result.data} bytes`);
      console.log("\n✅ Method is working - bot should play songs now!");
    } else {
      console.log(`   ❌ FFmpeg failed: ${result.reason}`);
      console.log(`   📊 Data received: ${result.data} bytes`);
    }
    
  } catch (error) {
    console.error("❌ Test failed:", error.message);
  }
}

testFFmpegYtDlp();