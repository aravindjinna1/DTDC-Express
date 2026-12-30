import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export const ROOT_DIR = path.resolve(__dirname, '../..');
export const CLIENT_DIR = path.resolve(ROOT_DIR, 'client');
export const SERVER_DIR = path.resolve(ROOT_DIR, 'server');
export const DIST_DIR = path.resolve(ROOT_DIR, 'dist');

// Load the global project-root .env file regardless of current working directory
dotenv.config({ path: path.resolve(ROOT_DIR, '.env') });

export const env = Object.freeze({
  NODE_ENV: process.env.NODE_ENV || 'development',
  IS_PROD: process.env.NODE_ENV === 'production',
  PORT: Number(process.env.PORT) || 3000,
  APP_URL: (process.env.APP_URL || '').trim().replace(/\/$/, ''),
  MONGODB_URI: (process.env.MONGODB_URI || '').trim(),
  JWT_SECRET: (process.env.JWT_SECRET || '').trim(),
  DATA_DIR: path.resolve(ROOT_DIR, '.mongodb-data'),
  GEOAPIFY_API_KEY: (process.env.GEOAPIFY_API_KEY || '').trim(),
  VITE_API_BASE_URL: (process.env.VITE_API_BASE_URL || '/api').trim(),
});
