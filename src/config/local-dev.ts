import { resolve } from 'path';

// Only an explicit process argument enables this; .env cannot opt a server in.
export const localDevMode = process.argv.includes('--local-dev');
export const localDevHost = '127.0.0.1';
export const localDevPort = 3066;
export const localDevOrigin = `http://${localDevHost}:${localDevPort}`;
export const localDevRoot = resolve('.websidian-dev');
