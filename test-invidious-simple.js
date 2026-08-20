async function testInvidious() {
  console.log("🧪 Testing Invidious streaming...");
  
  const instances = [
    "https://invidious.jing.rocks",
    "https://invidious.nerdvpn.de",
    "https://invidious.slipfox.xyz",
    "https://iv.ggtyler.dev"
  ];
  
  const videoId = "dQw4w9WgXcQ";
  
  for (const instance of instances) {
    try {
      const invidious_url = `${instance}/api/v1/videos/${videoId}?fields=formatStreams`;
      
      console.log(`\nTrying ${instance}...`);
      const response = await fetch(invidious_url, { signal: AbortSignal.timeout(5000) });
      const data = await response.json();
      
      if (!data.formatStreams || data.formatStreams.length === 0) {
        console.log("   ❌ No streams available");
        continue;
      }
      
      console.log(`   ✅ Found ${data.formatStreams.length} streams`);
      
      // Find audio stream
      const audioStream = data.formatStreams.find(s => s.mimeType && s.mimeType.includes('audio'));
      if (!audioStream) {
        console.log("   ❌ No audio stream found");
        continue;
      }
      
      console.log("   ✅ Found audio stream");
      console.log("      Mime:", audioStream.mimeType);
      console.log("      Bitrate:", audioStream.bitrate);
      
      console.log("\n✅ Invidious method works!");
      return;
      
    } catch (error) {
      console.log(`   ❌ Failed: ${error.message}`);
    }
  }
  
  console.error("\n❌ All Invidious instances failed");
}

testInvidious();