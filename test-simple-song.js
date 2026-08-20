import { exec } from "child_process";
import { promisify } from "util";

const execAsync = promisify(exec);

async function testSimpleSong() {
  console.log("🧪 Testing simple song playback...");
  
  try {
    // Test yt-dlp without cookies
    console.log("Testing yt-dlp without cookies...");
    const { stdout } = await execAsync('yt-dlp --get-url --no-warnings "https://www.youtube.com/watch?v=dQw4w9WgXcQ"');
    const urls = stdout.trim().split('\n');
    const audioUrl = urls.find(url => url.includes('mime=audio'));
    
    if (audioUrl) {
      console.log("✅ yt-dlp working - got audio URL");
      console.log("Audio URL length:", audioUrl.length);
    } else {
      console.log("❌ No audio URL found");
    }
    
    // Test direct streaming
    console.log("\nTesting direct yt-dlp streaming...");
    const ytdlpProcess = exec('yt-dlp -f bestaudio --no-warnings -o - "https://www.youtube.com/watch?v=dQw4w9WgXcQ"');
    
    let dataReceived = 0;
    let timeout;
    
    const testPromise = new Promise((resolve, reject) => {
      timeout = setTimeout(() => {
        ytdlpProcess.kill();
        reject(new Error("Timeout"));
      }, 10000);
      
      ytdlpProcess.stdout.on('data', (chunk) => {
        dataReceived += chunk.length;
        if (dataReceived > 100000) { // 100KB
          ytdlpProcess.kill();
          clearTimeout(timeout);
          resolve(dataReceived);
        }
      });
      
      ytdlpProcess.on('error', (err) => {
        clearTimeout(timeout);
        reject(err);
      });
      
      ytdlpProcess.stderr.on('data', (data) => {
        const error = data.toString();
        if (error.includes('ERROR') || error.includes('403')) {
          ytdlpProcess.kill();
          clearTimeout(timeout);
          reject(new Error(error));
        }
      });
    });
    
    try {
      const bytesReceived = await testPromise;
      console.log(`✅ Direct streaming working - received ${bytesReceived} bytes`);
    } catch (error) {
      console.log("❌ Direct streaming failed:", error.message);
    }
    
  } catch (error) {
    console.error("❌ Test failed:", error.message);
  }
}

testSimpleSong();