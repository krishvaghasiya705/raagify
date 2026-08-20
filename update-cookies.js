#!/usr/bin/env node

/**
 * Cookie Update Helper for Raagify Bot
 * 
 * This script helps you update YouTube cookies for better authentication.
 * Run this when you get 403 errors or authentication issues.
 */

import { exec } from 'child_process';
import { promisify } from 'util';
import fs from 'fs';

const execAsync = promisify(exec);

console.log('🍪 Raagify Cookie Update Helper\n');

async function testCookieMethod(method, description) {
  console.log(`Testing ${description}...`);
  try {
    const { stdout } = await execAsync(
      `yt-dlp --dump-json --no-warnings ${method} "https://www.youtube.com/watch?v=dQw4w9WgXcQ"`
    );
    const data = JSON.parse(stdout.trim().split('\n')[0]);
    console.log(`✅ ${description} works! Title: ${data.title}`);
    return true;
  } catch (error) {
    console.log(`❌ ${description} failed: ${error.message.split('\n')[0]}`);
    return false;
  }
}

async function main() {
  console.log('Testing different cookie methods...\n');

  // Test browser cookies (Chrome)
  const chromeWorks = await testCookieMethod(
    '--cookies-from-browser chrome',
    'Chrome browser cookies'
  );

  // Test browser cookies (Firefox)
  const firefoxWorks = await testCookieMethod(
    '--cookies-from-browser firefox',
    'Firefox browser cookies'
  );

  // Test existing cookie file
  const cookieFileWorks = await testCookieMethod(
    '--cookies "youtube-cookies.txt"',
    'Existing cookie file'
  );

  // Test without cookies
  const noCookiesWorks = await testCookieMethod(
    '',
    'No cookies (public videos only)'
  );

  console.log('\n📊 Results Summary:');
  console.log(`Chrome cookies: ${chromeWorks ? '✅ Working' : '❌ Not working'}`);
  console.log(`Firefox cookies: ${firefoxWorks ? '✅ Working' : '❌ Not working'}`);
  console.log(`Cookie file: ${cookieFileWorks ? '✅ Working' : '❌ Not working'}`);
  console.log(`No cookies: ${noCookiesWorks ? '✅ Working' : '❌ Not working'}`);

  console.log('\n💡 Recommendations:');
  
  if (chromeWorks) {
    console.log('✅ Chrome browser cookies are working! Your bot should work fine.');
    console.log('   Make sure you\'re logged into YouTube in Chrome.');
  } else if (firefoxWorks) {
    console.log('✅ Firefox browser cookies are working!');
    console.log('   Update your bot to use Firefox cookies instead of Chrome.');
  } else if (!cookieFileWorks) {
    console.log('⚠️  Your cookie file is expired or invalid.');
    console.log('   Options to fix:');
    console.log('   1. Log into YouTube in Chrome/Firefox and restart the bot');
    console.log('   2. Export fresh cookies manually using a browser extension');
    console.log('   3. Use the bot without cookies (limited functionality)');
  }

  if (!chromeWorks && !firefoxWorks && !cookieFileWorks) {
    console.log('\n🚨 All authentication methods failed!');
    console.log('   This might be due to:');
    console.log('   - YouTube blocking your IP temporarily');
    console.log('   - Need to solve a CAPTCHA in your browser');
    console.log('   - yt-dlp needs updating');
    console.log('\n   Try:');
    console.log('   1. Visit YouTube in your browser and solve any CAPTCHAs');
    console.log('   2. Update yt-dlp: pip install -U yt-dlp');
    console.log('   3. Wait a few minutes and try again');
  }
}

main().catch(console.error);