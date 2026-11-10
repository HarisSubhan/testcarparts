/**
 * Create (or reset) an application user from the command line.
 *
 *   node scripts/create-user.js <email> <password> [role] [username]
 *   role defaults to super_admin
 */
import "dotenv/config";
import { randomUUID } from "node:crypto";
import bcrypt from "bcryptjs";
import { pool, one, query } from "../src/config/database.js";

const [, , email, password, role = "super_admin", username] = process.argv;

if (!email || !password) {
  console.error("Usage: node scripts/create-user.js <email> <password> [role] [username]");
  process.exit(1);
}

if (password.length < 8) {
  console.error("Password must be at least 8 characters");
  process.exit(1);
}
const hash = await bcrypt.hash(password, 12);
const existing = await one("SELECT id FROM app_users WHERE LOWER(email) = ?", [email.toLowerCase()]);
const id = existing?.id ?? randomUUID();

const connection = await pool.getConnection();
try {
  await connection.beginTransaction();
  if (existing) {
    await connection.execute("UPDATE app_users SET encrypted_password = ?, updated_at = NOW(3) WHERE id = ?", [hash, id]);
    console.log(`Password updated for ${email}`);
  } else {
    await connection.execute("INSERT INTO app_users (id,email,encrypted_password,email_confirmed_at) VALUES (?,?,?,NOW(3))", [id, email.toLowerCase(), hash]);
    await connection.execute("INSERT INTO profiles (id,username,email,status) VALUES (?,?,?,'active')", [id, username || email.split("@")[0], email.toLowerCase()]);
    console.log(`User created: ${email}`);
  }
  await connection.execute("INSERT IGNORE INTO user_roles (id,user_id,role) VALUES (UUID(),?,?)", [id, role]);
  await connection.commit();
} catch (error) {
  await connection.rollback();
  throw error;
} finally {
  connection.release();
}
console.log(`Role ensured: ${role}`);

await pool.end();
