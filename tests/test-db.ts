// Tests wipe this database, so it is never taken from DATABASE_URL.
export const TEST_DATABASE_URL =
  process.env.TEST_DATABASE_URL ?? "postgresql://deadlineos:deadlineos@localhost:55432/deadlineos_test";
