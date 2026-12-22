/**
 * Set a new password for a sign-in, on this computer only.
 *
 *   npm --prefix server run reset-password
 *
 * It lists the accounts (name, email, company), asks which email to change and
 * then asks for the new password twice. What you type for the password is not
 * shown on the screen and is never sent anywhere: it is saved, scrambled, in
 * your own database. The account is also switched back on if it was turned off.
 */
import 'dotenv/config';
import readline from 'node:readline';
import bcrypt from 'bcryptjs';
import { prismaAll } from '../services/prisma.js';

function ask(question: string, hidden = false): Promise<string> {
  return new Promise((resolve) => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true });
    if (hidden) {
      // Show a star for each key instead of the letter.
      const r = rl as unknown as { _writeToOutput: (s: string) => void; output: NodeJS.WriteStream };
      r._writeToOutput = (s: string) => {
        if (s.startsWith(question)) r.output.write(question + '*'.repeat(s.length - question.length));
        else if (s === '\r\n' || s === '\n' || s === '\r') r.output.write(s);
        else r.output.write('*'.repeat(s.length));
      };
    }
    rl.question(question, (answer) => {
      rl.close();
      if (hidden) process.stdout.write('\n');
      resolve(answer);
    });
  });
}

async function main() {
  // Which database this changes (the same one the app uses: DATABASE_URL in server/.env).
  try {
    const u = new URL(process.env.DATABASE_URL ?? '');
    console.log(`\nDatabase: ${u.pathname.replace('/', '')} on ${u.hostname}:${u.port || '5432'}`);
  } catch {
    /* no URL to show */
  }
  const users = await prismaAll.user.findMany({ orderBy: { createdAt: 'asc' } });
  const companies = await prismaAll.company.findMany().catch(() => [] as { id: string; name: string }[]);
  const companyName = (id: string) => companies.find((c) => c.id === id)?.name ?? id;
  if (!users.length) {
    console.log('There are no accounts in this database yet. Run "npm --prefix server run db:seed" to create the first admin.');
    return;
  }
  console.log('\nAccounts in this database:\n');
  for (const u of users) {
    console.log(`  ${u.email.padEnd(36)} ${u.name} · ${u.role}${u.platformAdmin ? ' · super admin' : ''}${u.isActive ? '' : ' · turned off'} · ${companyName(u.companyId)}`);
  }
  console.log('');
  const email = (await ask('Email to set a new password for: ')).trim().toLowerCase();
  const user = users.find((u) => u.email.trim().toLowerCase() === email);
  if (!user) {
    console.log(`No account with the email "${email}". Nothing was changed.`);
    return;
  }
  const pw = await ask('New password (at least 8 characters): ', true);
  if (pw.length < 8) {
    console.log('The password needs at least 8 characters. Nothing was changed.');
    return;
  }
  const again = await ask('Type the new password again: ', true);
  if (again !== pw) {
    console.log('The two passwords are not the same. Nothing was changed.');
    return;
  }
  await prismaAll.user.update({ where: { id: user.id }, data: { email: user.email.trim().toLowerCase(), passwordHash: await bcrypt.hash(pw, 12), isActive: true } });
  console.log(`\nDone. ${user.email} can now sign in with the new password.\n`);
}

main()
  .catch((e) => {
    console.error('Could not change the password:', e instanceof Error ? e.message : e);
    process.exitCode = 1;
  })
  .finally(() => prismaAll.$disconnect());
