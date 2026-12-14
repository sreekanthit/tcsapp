/**
 * File storage for textures, design screenshots and quotation PDFs.
 *
 *  - If AWS S3 is configured (AWS_S3_BUCKET + credentials) → files go to S3.
 *  - Otherwise → files are saved in server/uploads/ and served at /uploads/…
 *
 * So the app works on a laptop with no AWS account, and moves to S3 in
 * production just by filling in the .env file.
 */
import { promises as fs } from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { config } from './config.js';
import { HttpError } from '../middleware/errors.js';

const s3 = config.s3.enabled ? new S3Client({ region: config.s3.region }) : null;

export const storageMode = s3 ? 's3' : 'local';

const EXT: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
  'application/pdf': 'pdf',
  'model/gltf-binary': 'glb',
};

export interface StoredFile {
  url: string;
  key: string;
}

/** Saves bytes under a folder ("textures", "snapshots", "quotations") and returns its public URL. */
export async function saveFile(folder: string, data: Buffer, contentType: string, baseName?: string): Promise<StoredFile> {
  const ext = EXT[contentType];
  if (!ext) throw new HttpError(400, `Unsupported file type: ${contentType}`);
  const safe = (baseName ?? '').replace(/[^\w-]+/g, '_').slice(0, 60);
  const key = `${folder}/${new Date().toISOString().slice(0, 10)}/${safe ? safe + '_' : ''}${crypto.randomBytes(6).toString('hex')}.${ext}`;

  if (s3) {
    await s3.send(new PutObjectCommand({ Bucket: config.s3.bucket, Key: key, Body: data, ContentType: contentType, CacheControl: 'public, max-age=31536000' }));
    const base = config.s3.publicBaseUrl || `https://${config.s3.bucket}.s3.${config.s3.region}.amazonaws.com`;
    return { url: `${base.replace(/\/$/, '')}/${key}`, key };
  }

  const full = path.resolve(config.uploadDir, key);
  await fs.mkdir(path.dirname(full), { recursive: true });
  await fs.writeFile(full, data);
  return { url: `${config.publicUrl.replace(/\/$/, '')}/uploads/${key}`, key };
}

/** Saves an image sent by the browser as a data-URL (screenshots). */
export async function saveDataUrl(folder: string, dataUrl: string, baseName?: string): Promise<StoredFile> {
  const m = /^data:(image\/(?:png|jpeg|webp));base64,(.+)$/.exec(dataUrl);
  if (!m) throw new HttpError(400, 'Invalid image data');
  const buf = Buffer.from(m[2], 'base64');
  if (buf.length > 8 * 1024 * 1024) throw new HttpError(413, 'Image is too large');
  return saveFile(folder, buf, m[1], baseName);
}

export const isDataUrl = (v: unknown): v is string => typeof v === 'string' && v.startsWith('data:image/');
