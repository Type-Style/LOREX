import express from 'express';
import axios from 'axios';
import { readFileSync } from 'fs';
import { join } from 'path';
import type { AddressInfo } from 'net';
import type { Server } from 'http';
import loginRouter from '../controller/login';
import cache from '../middleware/cache';
import * as error from '../middleware/error';
import { crypt } from '../scripts/crypt';

// Match the in-process production-guard tests: avoid writing logs into src/httpdocs.
jest.mock('../scripts/logger', () => ({
  __esModule: true,
  default: { log: jest.fn(), error: jest.fn() },
}));

jest.setTimeout(10000);
let server: Server;
let base: string;
const original = {
  NODE_ENV: process.env.NODE_ENV,
  KEY: process.env.KEY,
  USER_TEST: process.env.USER_TEST,
};

beforeAll(async () => {
  process.env.NODE_ENV = 'development';
  process.env.KEY = 'version-test-key';
  process.env.USER_TEST = await crypt('test', true);

  const app = express();
  app.use((req, res, next) => { res.locals.ip = '127.0.0.1'; next(); });
  app.use(cache);
  app.use(express.urlencoded({ extended: true }));
  app.use('/login', loginRouter);
  app.use(error.handler);
  await new Promise<void>(resolve => {
    server = app.listen(0, () => {
      base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
      resolve();
    });
  });
});

afterAll(async () => {
  for (const [key, value] of Object.entries(original)) {
    if (value === undefined) { delete process.env[key]; } else { process.env[key] = value; }
  }
  await new Promise<void>(resolve => server.close(() => resolve()));
});

async function login(password: string) {
  const csrf = await axios.post<string>(`${base}/login/csrf`, undefined, {
    headers: { 'x-requested-with': 'XMLHttpRequest' },
  });
  return axios.post(`${base}/login`, new URLSearchParams({ user: 'TEST', password, csrfToken: csrf.data }).toString(), {
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    validateStatus: () => true,
  });
}

describe('login version', () => {
  it('returns the package version alongside the token after successful login', async () => {
    const response = await login('test');
    const packageJson = JSON.parse(readFileSync(join(__dirname, '../../package.json'), 'utf8'));

    expect(response.status).toBe(200);
    expect(response.data).toEqual({ token: expect.any(String), version: packageJson.version });
    expect(response.headers['cache-control']).toBe('no-store');
  });

  it('does not disclose the version for invalid credentials', async () => {
    const response = await login('wrong');

    expect(response.status).toBe(403);
    expect(response.data).not.toHaveProperty('version');
    expect(response.headers['cache-control']).toBe('no-store');
  });
});
