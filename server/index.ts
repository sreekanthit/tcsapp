/**
 * The Cubik Spaces – API server.
 *
 * Development:  npm run dev     (API on http://localhost:4000, the React app runs separately on :5173)
 * Production:   build the React app (npm run build in the project root), then
 *               npm start – this server also serves the built app from ../dist.
 */
import path from 'node:path';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { config } from './services/config.js';
import { storageMode } from './services/storage.js';
import { api } from './routes/index.js';
import { hooks } from './calling/hooks.js';
import { attachExotelStream } from './calling/exotelStream.js';
import { startFollowUpEngine } from './calling/followUp.js';
import { startBillingReminders } from './calling/billing.js';
import { startLiveCall } from './calling/dialer.js';
import { errorHandler, notFound } from './middleware/errors.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const app = express();

app.set('trust proxy', 1); // correct client IPs behind AWS load balancers / nginx
app.use(
  helmet({
    // The 3D viewer uses WebGL, blob: URLs for GLB files and data: images.
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        // 'wasm-unsafe-eval' lets the GLB loader run its WebAssembly mesh decoders;
        // gstatic.com hosts the Draco decoder used for Draco-compressed Blender exports.
        scriptSrc: ["'self'", "'wasm-unsafe-eval'", 'https://www.gstatic.com'],
        styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
        fontSrc: ["'self'", 'https://fonts.gstatic.com', 'data:'],
        imgSrc: ["'self'", 'data:', 'blob:', 'https:'],
        connectSrc: ["'self'", 'blob:', 'data:', 'https:'],
        workerSrc: ["'self'", 'blob:'],
      },
    },
    crossOriginEmbedderPolicy: false,
    crossOriginResourcePolicy: { policy: 'cross-origin' },
  }),
);
if (config.corsOrigins.length) app.use(cors({ origin: config.corsOrigins }));
// Webhooks from Exotel / Meta / your website (own body parsers, secret-protected).
app.use('/api/hooks', hooks);
// Screenshots are sent as data-URLs, so allow fairly large JSON bodies.
app.use(express.json({ limit: '16mb' }));

// Locally stored files (used when S3 is not configured).
app.use('/uploads', express.static(path.resolve(config.uploadDir), { maxAge: '30d', fallthrough: false }));

app.use('/api', api);
app.use('/api', notFound);

// Serve the built React app if it exists (production / single-server mode).
const dist = path.resolve(here, '../dist');
if (existsSync(path.join(dist, 'index.html'))) {
  // index.html is never kept by the browser, so an update shows at once; the files it
  // points to have a new name after every build and can be kept for long.
  app.use(express.static(dist, {
    index: 'index.html',
    setHeaders: (res, file) => res.setHeader('Cache-Control', file.endsWith('.html') ? 'no-cache' : file.includes(`${path.sep}assets${path.sep}`) ? 'public, max-age=31536000, immutable' : 'public, max-age=3600'),
  }));
  // A missing screen file (an old build's name) is a 404, never the app page.
  app.get('/assets/*', (_req, res) => res.status(404).type('text/plain').send('Not found. Reload the app to load the new version.'));
  app.get('*', (_req, res) => {
    res.setHeader('Cache-Control', 'no-cache');
    res.sendFile(path.join(dist, 'index.html'));
  });
}

app.use(errorHandler);

const server = app.listen(config.port, () => {
  console.log(`\n  Cubik Spaces API running on http://localhost:${config.port}`);
  console.log(`  File storage: ${storageMode === 's3' ? `AWS S3 (${config.s3.bucket})` : `local folder "${config.uploadDir}"`}\n`);
});

// AI calling: live call audio from Exotel, and automatic follow-ups (only act when test mode is off).
attachExotelStream(server);
startFollowUpEngine((lead, by) => startLiveCall(lead, by));
// Payment reminders to clients (only act when test mode is off).
startBillingReminders();
