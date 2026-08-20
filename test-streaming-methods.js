import { exec, spawn } from "child_process";
import { promisify } from "util";

const execAsync = promisify(exec);

async function testStreamingMethods() {
  console.log("🧪 Testing different streaming methods...");
  
  const testUrl = "https://www.youtube.com/watch?v=dQw4w9WgXcQ";
  
  // Method 1: Get URL first, then stream
  console.log("\n1. Testing URL extraction + FFmpeg...");
  try {
    const { stdout } = await execAsync(`yt-dlp -f bestaudio --get-url --no-warnings "${testUrl}"`);
    const audioUrl = stdout.trim();
    console.log("   ✅ Got audio URL:", audioUrl.substring(0, 100) + "...");
    
    // Test if the URL works with a simple request
    const testStream = spawn('curl', ['-s', '-I', audioUrl]);
    
    const curlPromise = new Promise((resolve) => {
      let output = '';
      testStream.stdout.on('data', (data) => {
        output += data.toString();
      });
      testStream.on('close', (code) => {
        resolve({ code, output });
      });
      setTimeout(() => {
        testStream.kill();
        resolve({ code: -1, output: 'timeout' });
      }, 5000);
    });
    
    const curlResult = await curlPromise;
    if (curlResult.output.includes('200 OK')) {
      console.log("   ✅ URL is accessible");
    } else if (curlResult.output.includes('403')) {
      console.log("   ❌ URL returns 403 Forbidden");
    } else {
      console.log("   ⚠️ URL test inconclusive:", curlResult.output.substring(0, 100));
    }
    
  } catch (error) {
    console.log("   ❌ URL extraction failed:", error.message);
  }
  
  // Method 2: Direct yt-dlp streaming with shorter format
  console.log("\n2. Testing direct yt-dlp streaming (webm audio only)...");
  const ytdlp2 = spawn('yt-dlp', [
    '-f', 'bestaudio[ext=webm]',
    '--no-warnings',
    '-o', '-',
    testUrl
  ]);
  
  const directPromise = new Promise((resolve) => {
    let dataReceived = 0;
    let started = false;
    
    const timeout = setTimeout(() => {
      ytdlp2.kill();
      resolve({ success: false, data: dataReceived, reason: 'timeout' });
    }, 10000);
    
    ytdlp2.stdout.on('data', (chunk) => {
      dataReceived += chunk.length;
      if (!started) {
        started = true;
        console.log("   ✅ Direct streaming started");
      }
      
      if (dataReceived > 100000) {
        ytdlp2.kill();
        clearTimeout(timeout);
        resolve({ success: true, data: dataReceived });
      }
    });
    
    ytdlp2.stderr.on('data', (data) => {
      const error = data.toString();
      if (error.includes('ERROR')) {
        ytdlp2.kill();
        clearTimeout(timeout);
        resolve({ success: false, data: dataReceived, reason: error.trim() });
      }
    });
    
    ytdlp2.on('error', (err) => {
      clearTimeout(timeout);
      resolve({ success: false, data: dataReceived, reason: err.message });
    });
  });
  
  const directResult = await directPromise;
  if (directResult.success) {
    console.log(`   ✅ Direct streaming works! Received ${directResult.data} bytes`);
  } else {
    console.log(`   ❌ Direct streaming failed: ${directResult.reason}`);
    console.log(`   📊 Data received: ${directResult.data} bytes`);
  }
  
  // Method 3: Test with different format selection
  console.log("\n3. Testing with worst quality (fastest)...");
  const ytdlp3 = spawn('yt-dlp', [
    '-f', 'worstaudio',
    '--no-warnings',
    '-o', '-',
    testUrl
  ]);
  
  const worstPromise = new Promise((resolve) => {
    let dataReceived = 0;
    let started = false;
    
    const timeout = setTimeout(() => {
      ytdlp3.kill();
      resolve({ success: false, data: dataReceived, reason: 'timeout' });
    }, 8000);
    
    ytdlp3.stdout.on('data', (chunk) => {
      dataReceived += chunk.length;
      if (!started) {
        started = true;
        console.log("   ✅ Worst quality streaming started");
      }
      
      if (dataReceived > 50000) {
        ytdlp3.kill();
        clearTimeout(timeout);
        resolve({ success: true, data: dataReceived });
      }
    });
    
    ytdlp3.stderr.on('data', (data) => {
      const error = data.toString();
      if (error.includes('ERROR')) {
        ytdlp3.kill();
        clearTimeout(timeout);
        resolve({ success: false, data: dataReceived, reason: error.trim() });
      }
    });
  });
  
  const worstResult = await worstPromise;
  if (worstResult.success) {
    console.log(`   ✅ Worst quality works! Received ${worstResult.data} bytes`);
  } else {
    console.log(`   ❌ Worst quality failed: ${worstResult.reason}`);
  }
  
  console.log("\n🎯 Recommendations:");
  if (directResult.success || worstResult.success) {
    console.log("✅ Direct yt-dlp streaming should work");
  } else {
    console.log("❌ Direct streaming has issues - may need alternative approach");
  }
}

testStreamingMethods();