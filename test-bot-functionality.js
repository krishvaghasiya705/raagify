import { exec } from "child_process";
import { promisify } from "util";

const execAsync = promisify(exec);

async function testBotFunctionality() {
  console.log("🧪 Testing bot functionality improvements...");
  
  try {
    // Test 1: Check if yt-dlp works with simple songs
    console.log("\n1. Testing yt-dlp with popular song (no cookies)...");
    const { stdout } = await execAsync('yt-dlp --dump-json --no-warnings "https://www.youtube.com/watch?v=dQw4w9WgXcQ"');
    const data = JSON.parse(stdout.trim().split('\n')[0]);
    console.log(`✅ Song found: "${data.title}" by ${data.uploader}`);
    console.log(`   Duration: ${data.duration}s`);
    
    // Test 2: Check direct streaming capability
    console.log("\n2. Testing direct yt-dlp streaming...");
    const streamTest = exec('yt-dlp -f bestaudio --no-warnings -o - "https://www.youtube.com/watch?v=dQw4w9WgXcQ"');
    
    let streamData = 0;
    let streamStarted = false;
    
    const streamPromise = new Promise((resolve, reject) => {
      const timeout = setTimeout(() => {
        streamTest.kill();
        resolve({ success: false, reason: "timeout", data: streamData });
      }, 8000);
      
      streamTest.stdout.on('data', (chunk) => {
        streamData += chunk.length;
        if (!streamStarted) {
          streamStarted = true;
          console.log("   ✅ Stream started, receiving data...");
        }
        
        if (streamData > 200000) { // 200KB should be enough to verify
          streamTest.kill();
          clearTimeout(timeout);
          resolve({ success: true, data: streamData });
        }
      });
      
      streamTest.stderr.on('data', (data) => {
        const error = data.toString();
        if (error.includes('ERROR') || error.includes('403')) {
          streamTest.kill();
          clearTimeout(timeout);
          resolve({ success: false, reason: error.trim(), data: streamData });
        }
      });
      
      streamTest.on('error', (err) => {
        clearTimeout(timeout);
        resolve({ success: false, reason: err.message, data: streamData });
      });
    });
    
    const result = await streamPromise;
    
    if (result.success) {
      console.log(`   ✅ Direct streaming works! Received ${result.data} bytes`);
    } else {
      console.log(`   ❌ Direct streaming failed: ${result.reason}`);
      console.log(`   📊 Data received before failure: ${result.data} bytes`);
    }
    
    // Test 3: Check search functionality
    console.log("\n3. Testing search functionality...");
    try {
      const searchResult = await execAsync('yt-dlp --dump-json --no-warnings "ytsearch1:never gonna give you up"');
      const searchData = JSON.parse(searchResult.stdout.trim().split('\n')[0]);
      console.log(`   ✅ Search works: Found "${searchData.title}"`);
    } catch (searchError) {
      console.log(`   ❌ Search failed: ${searchError.message}`);
    }
    
    console.log("\n🎯 Summary:");
    console.log("- Bot should now work better with popular songs");
    console.log("- Improved error handling and user messages");
    console.log("- Direct yt-dlp streaming as primary method");
    console.log("- Better timeout handling");
    
    console.log("\n💡 To test the bot:");
    console.log("1. Join a voice channel in Discord");
    console.log("2. Use /play never gonna give you up");
    console.log("3. The bot should connect and play the song");
    
  } catch (error) {
    console.error("❌ Test failed:", error.message);
  }
}

testBotFunctionality();