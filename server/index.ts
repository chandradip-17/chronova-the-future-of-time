import { existsSync } from 'node:fs';
import { createApp } from './app.js';

if (existsSync('.env')) process.loadEnvFile('.env');
const { ANTHROPIC_API_KEY, ANTHROPIC_AUTH_TOKEN, CHRONO_AI_ENABLED, TRUST_PROXY } = process.env;
// An empty value in .env must not shadow a sign-in made with `ant auth login`.
if (ANTHROPIC_API_KEY === '') delete process.env.ANTHROPIC_API_KEY;

const aiEnabled = !!ANTHROPIC_API_KEY || !!ANTHROPIC_AUTH_TOKEN || CHRONO_AI_ENABLED === '1';
const port = Number(process.env.PORT) || 8787;
createApp({ aiEnabled, trustProxy: TRUST_PROXY === '1' }).listen(port, () => {
  console.log(`CHRONOVA server on http://localhost:${port} (CHRONO AI: ${aiEnabled ? 'Claude connected' : 'on-device only'})`);
});
