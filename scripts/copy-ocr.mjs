/**
 * Copies the text reader (Tesseract OCR, free and offline) into public/ocr before a build, so the
 * app reads scanned floor plans from its own server: no AI key, nothing sent elsewhere.
 * The files come from node_modules (npm install), so they are not kept in git.
 */
import { copyFileSync, existsSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const out = path.join(root, 'public', 'ocr');
mkdirSync(out, { recursive: true });
const files = [
  ['node_modules/tesseract.js/dist/worker.min.js', 'worker.min.js'],
  ['node_modules/tesseract.js-core/tesseract-core-lstm.wasm.js', 'tesseract-core-lstm.wasm.js'],
  ['node_modules/tesseract.js-core/tesseract-core-simd-lstm.wasm.js', 'tesseract-core-simd-lstm.wasm.js'],
  ['node_modules/@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz', 'eng.traineddata.gz'],
];
let missing = 0;
for (const [from, to] of files) {
  const src = path.join(root, from);
  if (!existsSync(src)) {
    missing++;
    continue;
  }
  copyFileSync(src, path.join(out, to));
}
if (missing) console.warn('  The plan text reader is not installed yet: run "npm install" in the project folder, then build again.');
