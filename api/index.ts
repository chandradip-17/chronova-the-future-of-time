/** The same Express app as `npm start`, as a Vercel function. Vercel serves the static files itself. */
// Vercel runs these files unbundled, so relative imports from here down need their .js extension.
import { createApp } from '../server/app.js';

const { ANTHROPIC_API_KEY, ANTHROPIC_AUTH_TOKEN } = process.env;

// Vercel sets X-Forwarded-For itself, so the address used for rate limiting can be trusted.
export default createApp({ aiEnabled: !!(ANTHROPIC_API_KEY || ANTHROPIC_AUTH_TOKEN), trustProxy: true });
