// npm run demo: local hub + fixed demo key (urd_demo_key) + sample history on first run.
// Works the same on Windows, macOS and Linux (no shell env syntax needed).
process.env.URD_DEMO = '1';
await import('../src/standalone.js');
