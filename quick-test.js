#!/usr/bin/env node

import { exec } from 'child_process';
import { promisify } from 'util';

const execAsync = promisify(exec);

async function quickTest() {
  const testUrl = "https://www.youtube.com/watch?v=dQw4w9WgXcQ";
  
  console.log('🧪 Quick test of streaming methods...');
  
  // Test basic yt-dlp with cookies
  try {
    console.log('1. Testing basic yt-dlp with cookies...');
    const { stdout } = await Promise.race([
      execAsync(`yt-dlp -f bestaudio --get-url --no-warnings --cookies "youtube-cookies.txt" "${testUrl}"`),
      new Promise((_, reject) => setTimeout(() => reject(new Error('Timeout')), 8000))
    ]);
    
    if (stdout.trim().startsWith('http')) {
      console.log('✅ Basic yt-dlp works');
    } else {
      console.log('❌ Basic yt-dlp returned invalid URL');
    }
  } catch (error) {
    console.log('❌ Basic yt-dlp failed:', error.message);
  }
  
  // Test mobile user agent
  try {
    console.log('2. Testing mobile user agent...');
    const { stdout } = await Promise.race([
      execAsync(`yt-dlp -f bestaudio --get-url --no-warnings --user-agent "Mozilla/5.0 (Linux; Android 10; SM-G973F) AppleWebKit/537.36" --cookies "youtube-cookies.txt" "${testUrl}"`),
      new Promise((_, reject) => setTimeout(() => reject(new Error('Timeout')), 8000))
    ]);
    
    if (stdout.trim().startsWith('http')) {
      console.log('✅ Mobile user agent works');
    } else {
      console.log('❌ Mobile user agent returned invalid URL');
    }
  } catch (error) {
    console.log('❌ Mobile user agent failed:', error.message);
  }
  
  // Test without cookies
  try {
    console.log('3. Testing without cookies...');
    const { stdout } = await Promise.race([
      execAsync(`yt-dlp -f bestaudio --get-url --no-warnings "${testUrl}"`),
      new Promise((_, reject) => setTimeout(() => reject(new Error('Timeout')), 8000))
    ]);
    
    if (stdout.trim().startsWith('http')) {
      console.log('✅ No cookies works');
    } else {
      console.log('❌ No cookies returned invalid URL');
    }
  } catch (error) {
    console.log('❌ No cookies failed:', error.message);
  }
  
  console.log('\n🎯 Test complete! The bot should now handle 403 errors better.');
  console.log('💡 Try playing a song in Discord to test the full fallback system.');
}

quickTest().catch(console.error);