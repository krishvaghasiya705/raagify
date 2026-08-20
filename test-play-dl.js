#!/usr/bin/env node

import play from "play-dl";

async function testPlayDl() {
  const testUrl = "https://www.youtube.com/watch?v=ItOiOMEgbps";
  
  console.log('🧪 Testing play-dl with URL:', testUrl);
  
  try {
    console.log('1. Getting video info...');
    const info = await play.video_info(testUrl);
    console.log('✅ Video info:', {
      title: info.video_details.title,
      duration: info.video_details.durationInSec,
      id: info.video_details.id
    });
    
    console.log('2. Testing stream_from_info...');
    try {
      const stream = await play.stream_from_info(info, {
        quality: 0,
        discordPlayerCompatibility: true
      });
      console.log('✅ stream_from_info successful:', {
        type: stream.type,
        hasStream: !!stream.stream
      });
    } catch (streamError) {
      console.error('❌ stream_from_info failed:', streamError.message);
      
      console.log('3. Testing direct stream...');
      try {
        const directStream = await play.stream(testUrl, {
          quality: 0,
          discordPlayerCompatibility: true
        });
        console.log('✅ Direct stream successful:', {
          type: directStream.type,
          hasStream: !!directStream.stream
        });
      } catch (directError) {
        console.error('❌ Direct stream also failed:', directError.message);
      }
    }
    
  } catch (error) {
    console.error('❌ Test failed:', error.message);
  }
}

testPlayDl().catch(console.error);