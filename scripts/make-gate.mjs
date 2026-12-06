// node scripts/make-gate.mjs "new password"  -> prints the values for src/platform/gate.ts
import crypto from 'node:crypto';
const pw = process.argv[2];
if (!pw) { console.error('Usage: node scripts/make-gate.mjs "new password"'); process.exit(1); }
const salt = crypto.randomBytes(16), iterations = 210000;
console.log(`  salt: '${salt.toString('hex')}',\n  hash: '${crypto.pbkdf2Sync(pw, salt, iterations, 32, 'sha256').toString('hex')}',\n  iterations: ${iterations},`);
