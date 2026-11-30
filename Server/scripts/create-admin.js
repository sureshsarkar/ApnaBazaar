import dotenv from 'dotenv';
import { fileURLToPath } from 'node:url';
import readline from 'node:readline/promises';
import { stdin, stdout } from 'node:process';
import bcrypt from 'bcryptjs';
import { connectDatabase } from '../db.js';
import User from '../models/User.js';

dotenv.config({ path: fileURLToPath(new URL('../.env', import.meta.url)) });

const rl = readline.createInterface({ input: stdin, output: stdout });
function askHidden(label) {
  if (!stdin.isTTY || typeof stdin.setRawMode !== 'function') throw new Error('Run setup:admin in an interactive terminal so the password can be entered securely');
  stdout.write(label);
  stdin.setRawMode(true);
  stdin.resume();
  return new Promise((resolve, reject) => {
    let value = '';
    const finish = () => { stdin.off('data', onData); stdin.setRawMode(false); stdout.write('\n'); resolve(value); };
    const onData = chunk => {
      for (const char of chunk.toString('utf8')) {
        if (char === '\u0003') { stdin.off('data', onData); stdin.setRawMode(false); reject(new Error('Cancelled')); return; }
        if (char === '\r' || char === '\n') { finish(); return; }
        if (char === '\u007f' || char === '\b') { value = value.slice(0, -1); stdout.write('\b \b'); continue; }
        if (char >= ' ') { value += char; stdout.write('*'); }
      }
    };
    stdin.on('data', onData);
  });
}
try {
  await connectDatabase(process.env.MONGODB_URI);
  const name = (await rl.question('Super admin name: ')).trim();
  const email = (await rl.question('Super admin email: ')).trim().toLowerCase();
  rl.close();
  const password = await askHidden('Password (minimum 12 characters): ');
  if (!name || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || password.length < 12) throw new Error('Please provide a name, valid email, and password of at least 12 characters');
  if (await User.exists({ role: 'super_admin' })) throw new Error('A super admin already exists');
  const user = await User.create({ name, email, passwordHash: await bcrypt.hash(password, 12), role: 'super_admin' });
  console.log(`Super admin created for ${user.email}`);
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
} finally {
  rl.close();
  process.exit();
}
