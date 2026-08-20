// Simple rate limiter to avoid YouTube 403 errors
class RateLimiter {
  constructor() {
    this.lastRequest = 0;
    this.minDelay = 2000; // 2 seconds between requests
  }

  async waitIfNeeded() {
    const now = Date.now();
    const timeSinceLastRequest = now - this.lastRequest;
    
    if (timeSinceLastRequest < this.minDelay) {
      const waitTime = Math.max(0, this.minDelay - timeSinceLastRequest);
      if (waitTime > 0) {
        console.log(`⏳ Rate limiting: waiting ${waitTime}ms before next request`);
        await new Promise(resolve => setTimeout(resolve, waitTime));
      }
    }
    
    this.lastRequest = Date.now();
  }
}

export const rateLimiter = new RateLimiter();