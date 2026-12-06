import { scryptSync } from 'node:crypto';
import { hashPassword, verifyPassword } from './password-hasher';

describe('password-hasher', () => {
  it('verifies the password produced by registration hashing and rejects a different password', async () => {
    const password = 'Synthetic-test-password-123';
    const encodedHash = await hashPassword(password);

    expect(encodedHash).toMatch(/^scrypt\$32768\$8\$1\$[0-9a-f]{32}\$[0-9a-f]{128}$/);
    expect(await verifyPassword(password, encodedHash)).toBe(true);
    expect(await verifyPassword('Another-synthetic-password', encodedHash)).toBe(false);
  });

  it('verifies an existing-format scrypt hash using its encoded salt and parameters', async () => {
    const password = 'Synthetic-compatibility-password';
    const salt = Buffer.from('00112233445566778899aabbccddeeff', 'hex');
    const key = scryptSync(password, salt, 64, {
      N: 32768,
      r: 8,
      p: 1,
      maxmem: 64 * 1024 * 1024,
    });
    const encodedHash = `scrypt$32768$8$1$${salt.toString('hex')}$${key.toString('hex')}`;

    expect(await verifyPassword(password, encodedHash)).toBe(true);
    expect(await verifyPassword(`${password}!`, encodedHash)).toBe(false);
  });

  it('rejects malformed and unsupported scrypt encodings', async () => {
    await expect(verifyPassword('Synthetic-password', 'not-a-scrypt-hash')).resolves.toBe(false);
    await expect(verifyPassword('Synthetic-password', 'scrypt$16384$8$1$00112233445566778899aabbccddeeff$00')).resolves.toBe(false);
  });
});
