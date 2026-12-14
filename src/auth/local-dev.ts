import { randomBytes } from 'crypto';
import { lstatSync, mkdirSync, readFileSync, writeFileSync } from 'fs';
import type { Request, RequestHandler } from 'express';
import { join } from 'path';
import { localDevOrigin, localDevRoot } from '../config/local-dev';
import { UsersService } from '../users/users.service';
import { LocalDevRequest, localDevUser } from './auth.types';

export function prepareLocalDevDirectory() {
  if (process.env.NODE_ENV === 'production') {
    throw new Error('--local-dev cannot run with NODE_ENV=production');
  }
  mkdirSync(localDevRoot, { recursive: true, mode: 0o700 });
  if (!lstatSync(localDevRoot).isDirectory()) {
    throw new Error('The local dev data path must be a regular directory');
  }
  for (const name of ['app.db', 'vault.key', 'tus']) {
    if (
      lstatSync(join(localDevRoot, name), {
        throwIfNoEntry: false,
      })?.isSymbolicLink()
    ) {
      throw new Error(
        'The local dev data directory cannot contain linked state',
      );
    }
  }
}

export async function createLocalDevMiddleware(
  users: UsersService,
): Promise<RequestHandler> {
  const username = 'local-dev';
  const user =
    (await users.findByUsername(username)) ??
    (await users.create({
      username,
      passwordHash: '!',
      totpSecret: '',
      kdfSalt: '',
      recoverySalt: '',
      wrappedVaultKey: '',
      recoveryWrappedVaultKey: '',
    }));
  const identity = { id: user.id, username, storageId: user.storageId };
  const keyPath = join(localDevRoot, 'vault.key');
  try {
    writeFileSync(keyPath, randomBytes(32).toString('base64'), {
      flag: 'wx',
      mode: 0o600,
    });
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error;
  }
  const key = readFileSync(keyPath, 'utf8');
  if (!/^[A-Za-z0-9+/]{43}=$/.test(key)) {
    throw new Error('Invalid local dev vault key');
  }
  const host = new URL(localDevOrigin).host;
  return (req: Request & LocalDevRequest, res, next) => {
    const {
      origin,
      host: requestHost,
      'sec-fetch-site': fetchSite,
    } = req.headers;
    if (
      req.socket.remoteAddress !== '127.0.0.1' ||
      requestHost !== host ||
      (origin !== undefined && origin !== localDevOrigin) ||
      (fetchSite !== undefined &&
        fetchSite !== 'same-origin' &&
        fetchSite !== 'none')
    ) {
      res.status(403).end();
      return;
    }
    req[localDevUser] = identity;
    res.locals.localDevVaultKey = key;
    res.setHeader('Cache-Control', 'no-store');
    next();
  };
}
