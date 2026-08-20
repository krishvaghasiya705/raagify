import play from "play-dl";

async function testPlayDlStream() {
  console.log("🧪 Testing play-dl streaming...");
  
  try {
    const videoUrl = "https://www.youtube.com/watch?v=dQw4w9WgXcQ";
    
    console.log("Getting stream for:", videoUrl);
    const stream = await play.stream(videoUrl);
    
    if (stream && stream.stream) {
      console.log("✅ play-dl stream created successfully!");
      console.log("Stream info:", {
        readable: stream.stream.readable,
        type: stream.stream.constructor.name
      });
      
      // Test if we can read data
      let dataReceived = 0;
      const timeout = setTimeout(() => {
        console.log("⏰ Timeout waiting for data");
        process.exit(0);
      }, 5000);
      
      stream.stream.on('data', (chunk) => {
        dataReceived += chunk.length;
        console.log(`📊 Received ${dataReceived} bytes so far...`);
        
        if (dataReceived > 100000) {
          clearTimeout(timeout);
          console.log("✅ play-dl streaming works! Got enough data.");
          process.exit(0);
        }
      });
      
      stream.stream.on('error', (err) => {
        clearTimeout(timeout);
        console.error("❌ Stream error:", err.message);
        process.exit(1);
      });
      
    } else {
      console.error("❌ No stream returned from play-dl");
      process.exit(1);
    }
    
  } catch (error) {
    console.error("❌ play-dl streaming failed:", error.message);
    process.exit(1);
  }
}

testPlayDlStream();