import { TEST_DATABASE_URL } from "./test-db";

Object.assign(process.env, {
  DATABASE_URL: TEST_DATABASE_URL,
  AUTH_SECRET: "test-secret-test-secret-test-secret-1234",
  AUTH_GOOGLE_ID: "test-client-id",
  AUTH_GOOGLE_SECRET: "test-client-secret",
  ALLOWED_EMAIL: "student@example.test",
  TOKEN_ENCRYPTION_KEY: Buffer.alloc(32, 7).toString("base64"),
  APP_URL: "http://localhost:3000",
});
