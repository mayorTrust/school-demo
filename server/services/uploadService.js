import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import multer from 'multer';
import { v2 as cloudinary } from 'cloudinary';
import { fileURLToPath } from 'url';
import { env } from '../config/env.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
export const UPLOADS_DIR = path.resolve(__dirname, '../uploads');

if (!fs.existsSync(UPLOADS_DIR)) {
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}

const cloudinaryEnabled = Boolean(
  env.CLOUDINARY.cloudName && env.CLOUDINARY.apiKey && env.CLOUDINARY.apiSecret
);

if (cloudinaryEnabled) {
  cloudinary.config({
    cloud_name: env.CLOUDINARY.cloudName,
    api_key: env.CLOUDINARY.apiKey,
    api_secret: env.CLOUDINARY.apiSecret,
  });
}

const ALLOWED_MIME_TYPES = new Set([
  'application/pdf',
  'image/jpeg',
  'image/png',
  'image/webp',
]);

const MIME_TO_EXT = {
  'application/pdf': '.pdf',
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
};

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    cb(null, UPLOADS_DIR);
  },
  filename: (_req, file, cb) => {
    const ext = MIME_TO_EXT[file.mimetype] || '.bin';
    const safeName = `${crypto.randomUUID()}${ext}`;
    cb(null, safeName);
  },
});

export const uploadMiddleware = multer({
  storage,
  limits: {
    fileSize: 5 * 1024 * 1024, // 5 MB limit
  },
  fileFilter: (_req, file, cb) => {
    if (!ALLOWED_MIME_TYPES.has(file.mimetype)) {
      return cb(new Error('Unsupported file type. Only PDF, JPG, PNG, and WEBP files are allowed.'));
    }
    cb(null, true);
  },
});

export async function finalizeUploadedFile(file) {
  if (!file) return null;
  if (cloudinaryEnabled) {
    try {
      const resourceType = file.mimetype === 'application/pdf' ? 'raw' : 'image';
      const res = await cloudinary.uploader.upload(file.path, {
        folder: 'crestview-academy',
        resource_type: resourceType,
      });
      fs.unlink(file.path, () => {});
      return {
        url: res.secure_url,
        fileName: file.originalname,
        fileType: file.mimetype === 'application/pdf' ? 'pdf' : 'image',
      };
    } catch (err) {
      console.warn('Cloudinary upload failed, retaining local file:', err.message);
    }
  }
  return {
    url: `/api/uploads/${file.filename}`,
    fileName: file.originalname,
    fileType: file.mimetype === 'application/pdf' ? 'pdf' : 'image',
  };
}

export function resolveSafeUploadPath(requestedName) {
  if (!requestedName || typeof requestedName !== 'string') return null;
  const cleanName = path.basename(requestedName);
  const resolved = path.resolve(UPLOADS_DIR, cleanName);
  if (!resolved.startsWith(UPLOADS_DIR + path.sep)) {
    return null;
  }
  return resolved;
}
