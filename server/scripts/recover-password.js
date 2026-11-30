import { createInterface } from 'node:readline/promises';
import { Writable } from 'node:stream';
import mongoose from 'mongoose';
import { config } from '../src/config/env.js';
import { connectDatabase } from '../src/config/db.js';
import { recoverAccountPassword } from '../src/modules/auth/recovery.js';
import { validateLogin, validatePassword } from '../src/shared/validation.js';

async function question(prompt, hidden = false) {
  process.stdout.write(prompt);
  const output = hidden ? new Writable({ write(chunk, encoding, done) { done(); } }) : process.stdout;
  const input = createInterface({ input: process.stdin, output, terminal: true });
  const abort = new AbortController();
  input.once('SIGINT', () => abort.abort());
  try {
    return await input.question('', { signal: abort.signal });
  } finally {
    input.close();
    if (hidden) process.stdout.write('\n');
  }
}

try {
  if (!process.stdin.isTTY || !process.stdout.isTTY) throw new Error('Recovery requires an interactive terminal and an authorized operator.');
  const email = await question('Account email: ');
  const confirmation = await question('After independently verifying the account owner, type RECOVER to authorize the reset: ');
  if (confirmation !== 'RECOVER') throw new Error('Recovery cancelled.');
  const password = await question('New password (hidden): ', true);
  const repeated = await question('Confirm new password (hidden): ', true);
  if (password !== repeated) throw new Error('Passwords do not match.');
  const issues = [...validateLogin({ email, password }), ...validatePassword(password)];
  if (issues.length) throw new Error(issues.join('; '));
  await connectDatabase(config.mongoUri);
  await recoverAccountPassword({ email, password });
  console.log('Password recovered. Existing access tokens retain their configured expiry.');
} catch {
  console.error('Recovery failed or was cancelled. Check terminal access, verified identity, matching 8-128 character passwords, account and database configuration.');
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
