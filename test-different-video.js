#!/usr/bin/env node

import play from "play-dl";

async function testDifferentVideos() {
  const testUrls = [
    "https://www.youtube.com/watch?v=dQw4w9WgXcQ", // Rick Roll - very popular
    "https://www.youtube.com/watch?v=ItOiOMEgbps", // The problematic one
    "https://www.youtube.com/watch?v=9bZkp7q19f0" // Gangnam Style
  ];
  
  for (const testUrl of testUrls) {
    console.log(`\n🧪 Testing with URL: ${testUrl}`);
    
    try {
      console.log('1. Getting video info...');
      const info = await play.video_info(testUrl);
      console.log('✅ Video info:', {
        title: info.video_details.title.substring(0, 50) + '...',
        duration: info.video_details.durationInSec,
        id: info.video_details.id
      });
      
      console.log('2. Testing stream...');
      try {
        const stream = await play.stream_from_info(info, {
          quality: 0,
          discordPlayerCompatibility: true
        });
        console.log('✅ Stream successful:', {
          type: stream.type,
          hasStream: !!stream.stream
        });
      } catch (streamError) {
        console.error('❌ Stream failed:', streamError.message);
      }
      
    } catch (error) {
      console.error('❌ Video info failed:', error.message);
    }
  }
}

testDifferentVideos().catch(console.error);