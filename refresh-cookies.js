#!/usr/bin/env node

import { exec } from 'child_process';
import { promisify } from 'util';
import fs from 'fs';

const execAsync = promisify(exec);

console.log('🍪 Refreshing YouTube cookies...\n');

async function testCookieMethod(method, command) {
  try {
    console.log(`Testing ${method}...`);
    const { stdout } = await execAsync(command);
    const data = JSON.parse(stdout.trim().split('\n')[0]);
    console.log(`✅ ${method} works! Title: ${data.title}`);
    return true;
  } catch (error) {
    console.log(`❌ ${method} failed: ${error.message}`);
    return false;
  }
}

async function exportCookies(browser) {
  try {
    console.log(`\n🔄 Exporting cookies from ${browser}...`);
    const { stdout } = await execAsync(
      `yt-dlp --cookies-from-browser ${browser} --dump-json --no-warnings "https://www.youtube.com/watch?v=dQw4w9WgXcQ"`
    );
    
    // Extract cookies and save to file
    const { stderr } = await execAsync(
      `yt-dlp --cookies-from-browser ${browser} --cookies youtube-cookies-new.txt --dump-json --no-warnings "https://www.youtube.com/watch?v=dQw4w9WgXcQ"`
    );
    
    // Check if new cookies work
    const works = await testCookieMethod(
      'New cookie file',
      'yt-dlp --dump-json --no-warnings --cookies "youtube-cookies-new.txt" "https://www.youtube.com/watch?v=dQw4w9WgXcQ"'
    );
    
    if (works) {
      // Backup old cookies
      if (fs.existsSync('youtube-cookies.txt')) {
        fs.copyFileSync('youtube-cookies.txt', 'youtube-cookies-backup.txt');
        console.log('📦 Old cookies backed up to youtube-cookies-backup.txt');
      }
      
      // Replace with new cookies
      fs.copyFileSync('youtube-cookies-new.txt', 'youtube-cookies.txt');
      fs.unlinkSync('youtube-cookies-new.txt');
      console.log('✅ Cookies updated successfully!');
      return true;
    } else {
      fs.unlinkSync('youtube-cookies-new.txt');
      return false;
    }
  } catch (error) {
    console.log(`❌ Failed to export from ${browser}: ${error.message}`);
    return false;
  }
}

async function main() {
  // Test current cookies first
  const currentWorks = await testCookieMethod(
    'Current cookie file',
    'yt-dlp --dump-json --no-warnings --cookies "youtube-cookies.txt" "https://www.youtube.com/watch?v=dQw4w9WgXcQ"'
  );
  
  if (currentWorks) {
    console.log('\n✅ Current cookies are working fine!');
    console.log('💡 The 403 error might be due to YouTube\'s rate limiting or IP blocking.');
    console.log('💡 Try waiting a few minutes before playing songs again.');
    return;
  }
  
  console.log('\n🔄 Current cookies not working, trying to refresh...');
  
  // Try different browsers
  const browsers = ['chrome', 'firefox', 'edge'];
  
  for (const browser of browsers) {
    console.log(`\n🌐 Trying ${browser}...`);
    const success = await exportCookies(browser);
    if (success) {
      console.log(`\n🎉 Successfully refreshed cookies from ${browser}!`);
      console.log('🎵 You can now restart your bot and try playing music again.');
      return;
    }
  }
  
  console.log('\n❌ Could not refresh cookies from any browser.');
  console.log('\n💡 Manual steps to fix:');
  console.log('1. Open YouTube in your browser');
  console.log('2. Make sure you\'re logged in');
  console.log('3. Play a video to ensure cookies are fresh');
  console.log('4. Run this script again');
  console.log('\n💡 Alternative: Try using the bot without cookies (public videos only)');
}

main().catch(console.error);