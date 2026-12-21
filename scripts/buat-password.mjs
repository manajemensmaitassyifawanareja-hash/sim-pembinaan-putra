// Jalankan: node scripts/buat-password.mjs PasswordRahasia123
import crypto from "node:crypto";

const password = process.argv[2];
if (!password) {
  console.log("Pemakaian: node scripts/buat-password.mjs <password>");
  process.exit(1);
}

const salt = crypto.randomBytes(16).toString("hex");
const derived = crypto.scryptSync(password, salt, 64).toString("hex");
console.log(`scrypt:${salt}:${derived}`);
