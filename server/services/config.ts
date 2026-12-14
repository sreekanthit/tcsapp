/**
 * Reads settings from the environment (.env file). See .env.example.
 */
import 'dotenv/config';

function bool(v: string | undefined) {
  return v === 'true' || v === '1';
}

const isProd = process.env.NODE_ENV === 'production';

if (!process.env.JWT_SECRET && isProd) {
  throw new Error('JWT_SECRET must be set in production (see .env.example).');
}

export const config = {
  isProd,
  port: Number(process.env.PORT ?? 4000),
  jwtSecret: process.env.JWT_SECRET ?? 'dev-only-secret-change-me',
  jwtExpiresIn: process.env.JWT_EXPIRES_IN ?? '7d',
  /** Comma-separated list of allowed browser origins (only needed if the frontend is on another domain). */
  corsOrigins: (process.env.CORS_ORIGINS ?? '').split(',').map((s) => s.trim()).filter(Boolean),
  /** Public URL of this server, used to build absolute links to local uploads (optional). */
  publicUrl: process.env.PUBLIC_URL ?? '',
  s3: {
    bucket: process.env.AWS_S3_BUCKET ?? '',
    region: process.env.AWS_REGION ?? 'ap-south-1',
    /** Optional CDN / CloudFront base URL for files, e.g. https://cdn.cubikspaces.in */
    publicBaseUrl: process.env.S3_PUBLIC_BASE_URL ?? '',
    enabled: !!process.env.AWS_S3_BUCKET && (!!process.env.AWS_ACCESS_KEY_ID || bool(process.env.AWS_USE_INSTANCE_ROLE)),
  },
  /** Where files go when S3 is not configured. */
  uploadDir: process.env.UPLOAD_DIR ?? 'uploads',
};
