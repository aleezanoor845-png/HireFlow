import dataSource from './data-source';
import { User } from '../users/entities/user.entity';
import { hashPassword } from '../auth/password-hasher';

async function provisionAdmin() {
  const email = process.env.HIREFLOW_ADMIN_EMAIL?.trim().toLowerCase();
  const fullName = process.env.HIREFLOW_ADMIN_NAME?.trim();
  const password = process.env.HIREFLOW_ADMIN_PASSWORD;
  if (!email || !fullName || !password || Buffer.byteLength(password, 'utf8') < 12 || Buffer.byteLength(password, 'utf8') > 128) {
    throw new Error('Set HIREFLOW_ADMIN_EMAIL, HIREFLOW_ADMIN_NAME, and a 12–128 byte HIREFLOW_ADMIN_PASSWORD for this one-time command.');
  }

  await dataSource.initialize();
  try {
    await dataSource.transaction(async (manager) => {
      const users = manager.getRepository(User);
      const existing = await users.findOneBy({ email });
      if (existing) throw new Error('An account already uses that email. No account was changed.');
      await users.save(users.create({
        email,
        fullName,
        passwordHash: await hashPassword(password),
        role: 'ADMIN',
        status: 'ACTIVE',
        requestedCompanyName: null,
        reviewedByUserId: null,
        reviewedAt: null,
        reviewNote: null,
      }));
    });
    process.stdout.write(`Provisioned an active Admin account for ${email}.\n`);
  } finally {
    await dataSource.destroy();
  }
}

void provisionAdmin().catch((error: unknown) => {
  process.stderr.write(`${error instanceof Error ? error.message : 'Admin provisioning failed.'}\n`);
  process.exitCode = 1;
});
