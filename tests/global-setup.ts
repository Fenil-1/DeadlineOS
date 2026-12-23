import { execFileSync } from "node:child_process";
import { TEST_DATABASE_URL } from "./test-db";

/** `migrate deploy` creates the database if it does not exist. */
export default function setup() {
  execFileSync("npx", ["prisma", "migrate", "deploy"], {
    env: { ...process.env, DATABASE_URL: TEST_DATABASE_URL },
    stdio: "pipe",
  });
}
