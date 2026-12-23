import { describe, expect, it } from "vitest";
import { createRateLimiter } from "@/lib/gmail/rate-limit";
import { statesMatch } from "@/lib/gmail/state";
import { withRetry } from "@/lib/gmail/retry";
import { decrypt, encrypt } from "@/lib/security/encryption";

const key = Buffer.alloc(32, 1).toString("base64");

describe("refresh token encryption", () => {
  it("round-trips with a fresh IV each time", () => {
    const a = encrypt("token", key, "ctx");
    expect(a).not.toContain("token");
    expect(a).not.toBe(encrypt("token", key, "ctx"));
    expect(decrypt(a, key, "ctx")).toBe("token");
  });
  it("rejects tampering, a different context and a wrong key", () => {
    const value = encrypt("token", key, "ctx");
    const [v, iv, tag, data] = value.split(".");
    const flipped = Buffer.from(data!, "base64url");
    flipped[0]! ^= 1;
    expect(() => decrypt([v, iv, tag, flipped.toString("base64url")].join("."), key, "ctx")).toThrow();
    expect(() => decrypt(value, key, "other")).toThrow();
    expect(() => decrypt(value, Buffer.alloc(32, 2).toString("base64"), "ctx")).toThrow();
  });
});

describe("OAuth state and retries", () => {
  it("requires an exact state match", () => {
    expect(statesMatch("abc", "abc")).toBe(true);
    expect(statesMatch("abc", "abd")).toBe(false);
    expect(statesMatch(undefined, "abc")).toBe(false);
  });
  it("retries rate limits but not permanent errors", async () => {
    let calls = 0;
    const limited = async () => {
      if (++calls < 3) throw Object.assign(new Error("slow down"), { response: { status: 429 } });
      return "ok";
    };
    await expect(withRetry(limited, 5, 1)).resolves.toBe("ok");
    calls = 0;
    const denied = async () => {
      calls++;
      throw Object.assign(new Error("no"), { response: { status: 400 } });
    };
    await expect(withRetry(denied, 5, 1)).rejects.toThrow("no");
    expect(calls).toBe(1);
  });
});

describe("Gmail quota pacing", () => {
  it("keeps spend within the per-minute budget", async () => {
    let clock = 0;
    const take = createRateLimiter(
      4800,
      () => clock,
      async (ms) => void (clock += ms),
    );
    for (let i = 0; i < 160; i++) await take(60); // 9,600 units is two minutes of budget
    expect(clock).toBeGreaterThan(118_000);
    expect(clock).toBeLessThanOrEqual(120_000);
  });
});
