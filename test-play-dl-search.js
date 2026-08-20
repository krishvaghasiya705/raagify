import play from "play-dl";

async function testPlayDlSearch() {
  console.log("🧪 Testing play-dl search...");
  
  try {
    console.log("Searching for 'never gonna give you up'...");
    const results = await play.search("never gonna give you up", { limit: 1 });
    
    if (!results || results.length === 0) {
      console.error("❌ No results found");
      return;
    }
    
    const video = results[0];
    console.log("✅ Found video:");
    console.log("   Title:", video.title);
    console.log("   URL:", video.url);
    console.log("   Duration:", video.durationInSec, "seconds");
    
    // Try to get video info
    console.log("\nGetting video info...");
    const info = await play.video_info(video.url);
    console.log("✅ Got video info");
    console.log("   Title:", info.video_details.title);
    console.log("   Duration:", info.video_details.durationInSec, "seconds");
    
  } catch (error) {
    console.error("❌ Test failed:", error.message);
  }
}

testPlayDlSearch();