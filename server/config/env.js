import crypto from 'crypto';
import dotenv from 'dotenv';

dotenv.config();

const runtimeJwtFallback = crypto.randomBytes(32).toString('hex');

export const env = {
  PORT: parseInt(process.env.PORT || '3000', 10),
  NODE_ENV: process.env.NODE_ENV || 'development',
  IS_PROD: process.env.NODE_ENV === 'production',
  APP_URL: process.env.APP_URL || 'http://localhost:3000',
  MONGODB_URI: process.env.MONGODB_URI || '',
  JWT_SECRET: process.env.JWT_SECRET || runtimeJwtFallback,
  JWT_EXPIRES_IN: process.env.JWT_EXPIRES_IN || '12h',
  ADMIN_BOOTSTRAP_PASSCODE: process.env.ADMIN_BOOTSTRAP_PASSCODE || '',
  CLOUDINARY: {
    cloudName: process.env.CLOUDINARY_CLOUD_NAME || '',
    apiKey: process.env.CLOUDINARY_API_KEY || '',
    apiSecret: process.env.CLOUDINARY_API_SECRET || '',
  },
  SMTP: {
    host: process.env.SMTP_HOST || '',
    port: parseInt(process.env.SMTP_PORT || '587', 10),
    user: process.env.SMTP_USER || '',
    pass: process.env.SMTP_PASS || '',
    from: process.env.SMTP_FROM || 'Crestview Academy <admissions@crestview.sch.ng>',
  },
  SCHOOL_DEFAULTS: {
    schoolName: process.env.SCHOOL_NAME || 'Crestview Academy',
    motto: process.env.SCHOOL_MOTTO || 'Knowledge, Character, Service',
    email: process.env.SCHOOL_EMAIL || 'admissions@crestview.sch.ng',
    phone: process.env.SCHOOL_PHONE || '+234 803 123 4567',
    address: process.env.SCHOOL_ADDRESS || 'Plot 12, Crestview Road, Ikeja, Lagos State, Nigeria',
  },
};
