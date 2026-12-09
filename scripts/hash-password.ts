/**
 * Make the APP_PASSWORD_HASH value for your login password.
 *
 *   npm run hash-password
 */
import { createInterface } from "node:readline/promises";
import { hashPassword } from "../lib/password";

async function main() {
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  const pw = await rl.question("New password (at least 10 characters): ");
  rl.close();
  if (pw.length < 10) {
    console.error("Too short. Use at least 10 characters.");
    process.exit(1);
  }
  console.log("\nSet this as APP_PASSWORD_HASH in Vercel (and .env.local for local use):\n");
  console.log(hashPassword(pw));
}

main();
