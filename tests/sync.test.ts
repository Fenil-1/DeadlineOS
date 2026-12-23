import { auth } from "@googleapis/gmail";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "@/lib/db/client";
import { HistoryExpiredError } from "@/lib/gmail/errors";
import { getEmail, searchEmails } from "@/services/emails/repository";
import { accountStatus, claimSync, connectAccount, disconnectAccount } from "@/services/gmail-sync/account";
import { LOCK_STALE_MS } from "@/services/gmail-sync/lock";
import { acquireLock, runLockedSync } from "@/services/gmail-sync/sync";
import type { GmailClient, GmailMessage } from "@/types/gmail";
import { message } from "./fixtures";

/** In-memory mailbox with a two-item page size to exercise pagination. */
class FakeGmail implements GmailClient {
  mailbox = new Map<string, GmailMessage>();
  changes: string[] = [];
  cursor = 100;
  expired = false;
  failOn: string | null = null;
  fullFetches: string[] = [];

  add(...messages: GmailMessage[]) {
    for (const m of messages) {
      this.mailbox.set(m.id!, m);
      this.changes.push(m.id!);
      this.cursor++;
    }
  }
  async getProfile() {
    return { emailAddress: "student@example.test", historyId: String(this.cursor) };
  }
  async listMessageIds(_query: string, pageToken?: string) {
    // Mirrors the label exclusions Gmail applies for the query.
    const ids = [...this.mailbox.values()]
      .filter((m) => !m.labelIds?.some((l) => /^(SENT|SPAM|TRASH|CATEGORY_(PROMOTIONS|SOCIAL))$/.test(l)))
      .map((m) => m.id!);
    const start = Number(pageToken ?? 0);
    return { ids: ids.slice(start, start + 2), nextPageToken: start + 2 < ids.length ? String(start + 2) : undefined };
  }
  async getMessage(id: string, format: "full" | "minimal") {
    if (id === this.failOn) throw new Error("boom");
    if (format === "full") this.fullFetches.push(id);
    return this.mailbox.get(id) ?? null;
  }
  async listHistory() {
    if (this.expired) throw new HistoryExpiredError();
    return { messageIds: [...new Set(this.changes)], historyId: String(this.cursor) };
  }
  async getBodyData() {
    return "";
  }
}

let userId: string;
let accountId: string;
let gmail: FakeGmail;

async function sync() {
  const token = await acquireLock(accountId);
  if (!token) throw new Error("busy");
  const { historyId } = await db().emailAccount.findUniqueOrThrow({ where: { id: accountId } });
  return runLockedSync(accountId, token, gmail, historyId);
}
const account = () => db().emailAccount.findUniqueOrThrow({ where: { id: accountId } });
const stored = async () =>
  (await db().email.findMany({ orderBy: { gmailMessageId: "asc" } })).map((e) => e.gmailMessageId);

beforeEach(async () => {
  await db().user.deleteMany();
  userId = (await db().user.create({ data: { email: "student@example.test" } })).id;
  accountId = (await connectAccount(userId, "student@example.test", "refresh-token")).id;
  gmail = new FakeGmail();
  gmail.add(message("a"), message("b"), message("c"), message("sent", { labelIds: ["SENT"] }));
});
afterAll(() => db().$disconnect());

describe("initial sync", () => {
  it("imports every page, excludes sent mail and saves the cursor", async () => {
    await expect(sync()).resolves.toMatchObject({ mode: "initial" });
    expect(await stored()).toEqual(["a", "b", "c"]);
    expect(await account()).toMatchObject({ historyId: "104", syncStatus: "IDLE", syncLockToken: null });
  });

  it("stores the token encrypted and never reports it in the status", async () => {
    expect((await account()).encryptedRefreshToken).not.toContain("refresh-token");
    expect(JSON.stringify(await accountStatus(userId))).not.toMatch(/token/i);
  });
});

describe("interrupted initial sync", () => {
  it("resumes without refetching saved mail and keeps the first cursor", async () => {
    gmail.failOn = "c";
    await expect(sync()).rejects.toThrow("boom");
    expect(await stored()).toEqual(["a", "b"]);
    expect(await account()).toMatchObject({ historyId: null, pendingHistoryId: "104" });

    gmail.failOn = null;
    gmail.fullFetches = [];
    gmail.add(message("d"));
    await sync();
    expect(gmail.fullFetches.sort()).toEqual(["c", "d"]);
    expect(await account()).toMatchObject({ historyId: "104", pendingHistoryId: null });
  });
});

describe("incremental sync", () => {
  beforeEach(async () => {
    await sync();
    gmail.changes = [];
    gmail.fullFetches = [];
  });

  it("fetches only new mail and applies read, trash and delete changes", async () => {
    gmail.add(message("d"));
    gmail.mailbox.get("a")!.labelIds = ["INBOX"];
    gmail.mailbox.get("b")!.labelIds = ["TRASH"];
    gmail.mailbox.delete("c");
    gmail.changes.push("a", "b", "c");
    await expect(sync()).resolves.toMatchObject({ mode: "incremental" });
    expect(await stored()).toEqual(["a", "d"]);
    expect(gmail.fullFetches).toEqual(["d"]);
    expect((await db().email.findFirstOrThrow({ where: { gmailMessageId: "a" } })).isUnread).toBe(false);
  });

  it("never duplicates when the same changes are replayed", async () => {
    gmail.add(message("d"));
    await sync();
    await db().emailAccount.update({ where: { id: accountId }, data: { historyId: "104" } });
    await sync();
    expect(await stored()).toEqual(["a", "b", "c", "d"]);
  });

  it("keeps the old cursor when any message fails", async () => {
    gmail.add(message("d"), message("e"));
    gmail.failOn = "e";
    await expect(sync()).rejects.toThrow("boom");
    expect(await account()).toMatchObject({ historyId: "104", syncStatus: "ERROR", syncLockToken: null });
    gmail.failOn = null;
    await sync();
    expect(await stored()).toEqual(["a", "b", "c", "d", "e"]);
  });

  it("reconciles when the history cursor has expired", async () => {
    gmail.add(message("d"));
    gmail.mailbox.delete("a");
    gmail.expired = true;
    await expect(sync()).resolves.toMatchObject({ mode: "reconcile" });
    expect(await stored()).toEqual(["b", "c", "d"]);
    expect((await account()).historyId).toBe("105");
  });
});

describe("excluded categories", () => {
  it("skips Promotions, Social and spam but keeps Updates, Forums and archived mail", async () => {
    gmail.add(
      message("promo", { labelIds: ["INBOX", "CATEGORY_PROMOTIONS"] }),
      message("social", { labelIds: ["INBOX", "CATEGORY_SOCIAL"] }),
      message("spam", { labelIds: ["SPAM"] }),
      message("updates", { labelIds: ["INBOX", "CATEGORY_UPDATES"] }),
      message("forums", { labelIds: ["INBOX", "CATEGORY_FORUMS"] }),
      message("archived", { labelIds: [] }),
    );
    await sync();
    expect(await stored()).toEqual(["a", "archived", "b", "c", "forums", "updates"]);
  });

  it("removes mail moved into an excluded category and restores it when moved back", async () => {
    await sync();
    gmail.mailbox.get("a")!.labelIds = ["INBOX", "CATEGORY_PROMOTIONS"];
    await sync();
    expect(await stored()).toEqual(["b", "c"]);
    gmail.mailbox.get("a")!.labelIds = ["INBOX"];
    await sync();
    expect(await stored()).toEqual(["a", "b", "c"]);
  });
});

describe("locking and account state", () => {
  it("lets only one of many concurrent claims win", async () => {
    const claims = await Promise.all(Array.from({ length: 6 }, () => claimSync(accountId)));
    expect(claims.filter(Boolean)).toHaveLength(1);
  });

  it("recovers a lock left by a crashed process", async () => {
    await acquireLock(accountId);
    expect(await acquireLock(accountId)).toBeNull();
    await db().emailAccount.update({
      where: { id: accountId },
      data: { syncLockedAt: new Date(Date.now() - LOCK_STALE_MS - 1000) },
    });
    expect(await acquireLock(accountId)).not.toBeNull();
  });

  it("asks for reconnection when Google reports the grant revoked", async () => {
    gmail.getProfile = async () => {
      throw Object.assign(new Error("invalid_grant"), { response: { status: 400 } });
    };
    await expect(sync()).rejects.toThrow();
    expect((await account()).syncStatus).toBe("REAUTH_REQUIRED");
  });

  it("disconnecting drops the credential, keeps mail and stops an in-flight sync", async () => {
    await sync();
    const token = (await acquireLock(accountId))!;
    // Stubbed so tests never call Google; a failing revocation must not block disconnecting.
    const revoke = vi.spyOn(auth.OAuth2.prototype, "revokeToken").mockRejectedValue(new Error("offline"));
    await disconnectAccount(userId);
    expect(revoke).toHaveBeenCalledWith("refresh-token");
    revoke.mockRestore();
    gmail.add(message("z"));
    await expect(runLockedSync(accountId, token, gmail, "104")).rejects.toThrow("interrupted");
    expect(await account()).toMatchObject({ encryptedRefreshToken: null, syncStatus: "DISCONNECTED", historyId: null });
    expect(await acquireLock(accountId)).toBeNull();
  });
});

describe("search and ownership", () => {
  beforeEach(async () => {
    gmail.add(message("p", { subject: "100% attendance_rule" }));
    await sync();
  });

  it("searches sender and subject case-insensitively and literally", async () => {
    expect((await searchEmails(userId, { page: 1, sender: "PROF@college" })).total).toBe(4);
    expect((await searchEmails(userId, { page: 1, subject: "% attendance_" })).total).toBe(1);
    expect((await searchEmails(userId, { page: 1, subject: "%" })).total).toBe(1);
    expect((await searchEmails(userId, { page: 2, pageSize: 3 })).items).toHaveLength(1);
  });

  it("hides another user's email", async () => {
    const { id } = await db().email.findFirstOrThrow();
    const other = await db().user.create({ data: { email: "other@example.test" } });
    expect(await getEmail(other.id, id)).toBeNull();
    expect(await getEmail(userId, id)).not.toBeNull();
  });
});
