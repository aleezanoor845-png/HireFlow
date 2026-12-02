import { randomBytes, scrypt as scryptCallback, scryptSync, timingSafeEqual } from 'node:crypto';
import type { ScryptOptions } from 'node:crypto';

const COST = 1 << 15;
const BLOCK_SIZE = 8;
const PARALLELIZATION = 1;
const KEY_LENGTH = 64;
const SALT_LENGTH = 16;
const options: ScryptOptions = { N: COST, r: BLOCK_SIZE, p: PARALLELIZATION, maxmem: 64 * 1024 * 1024 };
const DUMMY_SALT = Buffer.from('hireflow-auth-dummy-salt');
const DUMMY_HASH = scryptSync('not-a-real-account-password', DUMMY_SALT, KEY_LENGTH, options);

function deriveKey(password: string, salt: Buffer): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scryptCallback(password, salt, KEY_LENGTH, options, (error, key) => {
      if (error) reject(error);
      else resolve(key as Buffer);
    });
  });
}

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(SALT_LENGTH);
  const key = await deriveKey(password, salt);
  return `scrypt$${COST}$${BLOCK_SIZE}$${PARALLELIZATION}$${salt.toString('hex')}$${key.toString('hex')}`;
}

export async function verifyPassword(password: string, encodedHash: string | null | undefined): Promise<boolean> {
  const parts = encodedHash?.split('$') ?? [];
  const encodedSalt = parts[4] ?? '';
  const encodedKey = parts[5] ?? '';
  const isValid = parts.length === 6
    && parts[0] === 'scrypt'
    && parts[1] === String(COST)
    && parts[2] === String(BLOCK_SIZE)
    && parts[3] === String(PARALLELIZATION)
    && /^[0-9a-f]{32}$/i.test(encodedSalt)
    && /^[0-9a-f]{128}$/i.test(encodedKey);
  const salt = isValid ? Buffer.from(encodedSalt, 'hex') : DUMMY_SALT;
  const expected = isValid ? Buffer.from(encodedKey, 'hex') : DUMMY_HASH;
  const actual = await deriveKey(password, salt);
  const matches = timingSafeEqual(actual, expected);
  return isValid && Boolean(encodedHash) && matches;
}
