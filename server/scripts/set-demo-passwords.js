import bcrypt from 'bcryptjs';
import { env } from '../config/env.js';
import { connectDB } from '../db/connect.js';
import { User } from '../models/index.js';

async function updateDemoPasswords() {
  if (env.IS_PROD) {
    throw new Error('Cannot update demo passwords in production.');
  }

  await connectDB();

  const passwordHash = await bcrypt.hash('Crestview@2026', 10);

  const result = await User.updateMany(
    { isDemo: true },
    { $set: { passwordHash } }
  );

  console.log(`Updated ${result.modifiedCount} demo accounts.`);
  process.exit(0);
}

updateDemoPasswords().catch((error) => {
  console.error(error);
  process.exit(1);
});