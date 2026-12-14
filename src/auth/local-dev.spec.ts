import type { Request, Response } from 'express';
import { readFileSync, writeFileSync } from 'fs';
import type { UsersService } from '../users/users.service';
import { LocalDevRequest, localDevUser } from './auth.types';
import { createLocalDevMiddleware } from './local-dev';

jest.mock('fs', () => ({
  ...jest.requireActual<object>('fs'),
  readFileSync: jest.fn(),
  writeFileSync: jest.fn(),
}));

describe('local dev middleware', () => {
  const identity = { id: 1, username: 'local-dev', storageId: 'dev-vault' };
  const key = Buffer.alloc(32, 1).toString('base64');
  const origin = 'http://127.0.0.1:3066';

  beforeEach(() => {
    jest.clearAllMocks();
    jest.mocked(readFileSync).mockReturnValue(key);
  });

  async function send(
    headers: Record<string, string> = {},
    remoteAddress = '127.0.0.1',
    hasUser = true,
  ) {
    const users = {
      findByUsername: jest.fn().mockResolvedValue(hasUser ? identity : null),
      create: jest.fn().mockResolvedValue(identity),
    };
    const middleware = await createLocalDevMiddleware(
      users as unknown as UsersService,
    );
    const req = {
      headers: { host: '127.0.0.1:3066', ...headers },
      socket: { remoteAddress },
    } as Request & LocalDevRequest;
    const res = {
      locals: {},
      status: jest.fn().mockReturnThis(),
      end: jest.fn(),
      setHeader: jest.fn(),
    };
    const next = jest.fn();
    middleware(req, res as unknown as Response, next);
    return { req, res, next, users };
  }

  it('creates a local user and supplies a persistent dev key', async () => {
    const { req, res, next, users } = await send(
      { origin },
      '127.0.0.1',
      false,
    );
    expect(users.create).toHaveBeenCalledWith(
      expect.objectContaining({ username: identity.username }),
    );
    expect(writeFileSync).toHaveBeenCalledWith(
      expect.stringMatching(/vault\.key$/),
      expect.any(String),
      { flag: 'wx', mode: 0o600 },
    );
    expect(req[localDevUser]).toEqual(identity);
    expect(res.locals).toEqual({ localDevVaultKey: key });
    expect(res.setHeader).toHaveBeenCalledWith('Cache-Control', 'no-store');
    expect(next).toHaveBeenCalled();
  });

  it.each([
    [{ host: 'local.example:3066' }, '127.0.0.1'],
    [{ origin: 'http://127.0.0.1:4000' }, '127.0.0.1'],
    [{ 'sec-fetch-site': 'cross-site' }, '127.0.0.1'],
    [{}, '192.0.2.1'],
  ] as const)(
    'rejects untrusted requests (%j, %s)',
    async (headers, address) => {
      const { req, res, next, users } = await send(headers, address);
      expect(users.create).not.toHaveBeenCalled();
      expect(res.status).toHaveBeenCalledWith(403);
      expect(req[localDevUser]).toBeUndefined();
      expect(res.locals).toEqual({});
      expect(next).not.toHaveBeenCalled();
    },
  );
});
