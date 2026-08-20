#!/usr/bin/env node

import play from "play-dl";

async function testPlayDlAdvanced() {
  const testUrl = "https://www.youtube.com/watch?v=ItOiOMEgbps";
  
  console.log('🧪 Advanced play-dl testing with URL:', testUrl);
  
  try {
    // Test if play-dl has any cookie support
    console.log('1. Testing play-dl cookie support...');
    try {
      await play.setToken({
        youtube: {
          cookie: 'youtube-cookies.txt'
        }
      });
      console.log('✅ Cookies set successfully');
    } catch (cookieError) {
      console.log('⚠️ Cookie setting failed:', cookieError.message);
    }
    
    console.log('2. Getting video info...');
    const info = await play.video_info(testUrl);
    console.log('✅ Video info:', {
      title: info.video_details.title,
      duration: info.video_details.durationInSec,
      id: info.video_details.id,
      formats: info.format.length
    });
    
    // Try different approaches
    const approaches = [
      { name: 'stream_from_info quality 0', func: () => play.stream_from_info(info, { quality: 0 }) },
      { name: 'stream_from_info quality 1', func: () => play.stream_from_info(info, { quality: 1 }) },
      { name: 'stream_from_info quality 2', func: () => play.stream_from_info(info, { quality: 2 }) },
      { name: 'direct stream quality 0', func: () => play.stream(testUrl, { quality: 0 }) },
      { name: 'direct stream quality 1', func: () => play.stream(testUrl, { quality: 1 }) },
      { name: 'stream_from_info no options', func: () => play.stream_from_info(info) },
      { name: 'direct stream no options', func: () => play.stream(testUrl) }
    ];
    
    for (const approach of approaches) {
      try {
        console.log(`3. Testing ${approach.name}...`);
        const stream = await approach.func();
        console.log(`✅ ${approach.name} successful:`, {
          type: stream.type,
          hasStream: !!stream.stream
        });
        break; // If one works, we're good
      } catch (error) {
        console.log(`❌ ${approach.name} failed:`, error.message);
      }
    }
    
  } catch (error) {
    console.error('❌ Advanced test failed:', error.message);
  }
}

testPlayDlAdvanced().catch(console.error);