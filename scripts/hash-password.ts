/**
 * Make the APP_PASSWORD_HASH value for your login password.
 *
 *   npm run hash-password
 *
 * The password is not shown while you type, and you type it twice.
 */
import { hashPassword } from "../lib/password";

let piped = ""; // unread piped input carried between questions

/** Read a line from the terminal without echoing it. */
function askHidden(prompt: string): Promise<string> {
  return new Promise((resolve) => {
    const { stdin, stdout } = process;
    stdout.write(prompt);
    if (!stdin.isTTY) {
      // Piped input (e.g. in scripts): read one line as-is.
      const take = () => {
        const nl = piped.indexOf("\n");
        if (nl < 0) return false;
        const line = piped.slice(0, nl).replace(/\r$/, "");
        piped = piped.slice(nl + 1);
        stdout.write("\n");
        resolve(line);
        return true;
      };
      if (take()) return;
      stdin.setEncoding("utf8");
      const onData = (d: string) => {
        piped += d;
        if (take()) {
          stdin.off("data", onData);
          stdin.pause();
        }
      };
      stdin.on("data", onData);
      return;
    }
    let value = "";
    stdin.setRawMode(true);
    stdin.resume();
    stdin.setEncoding("utf8");
    const onData = (key: string) => {
      for (const ch of key) {
        if (ch === "\r" || ch === "\n") {
          stdin.setRawMode(false);
          stdin.pause();
          stdin.off("data", onData);
          stdout.write("\n");
          resolve(value);
          return;
        }
        if (ch === "\u0003") {
          stdout.write("\n");
          process.exit(130); // Ctrl+C
        }
        if (ch === "\u007f" || ch === "\b") {
          if (value.length > 0) {
            value = value.slice(0, -1);
            stdout.write("\b \b");
          }
          continue;
        }
        value += ch;
        stdout.write("•");
      }
    };
    stdin.on("data", onData);
  });
}

async function main() {
  const pw = await askHidden("New password (at least 10 characters): ");
  if (pw.length < 10) {
    console.error("Too short. Use at least 10 characters.");
    process.exit(1);
  }
  const again = await askHidden("Type it again: ");
  if (again !== pw) {
    console.error("The two passwords don't match. Nothing was made; run it again.");
    process.exit(1);
  }
  console.log("\nSet this as APP_PASSWORD_HASH in Vercel (and .env.local for local use):\n");
  console.log(hashPassword(pw));
}

main();
