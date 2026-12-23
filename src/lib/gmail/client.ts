import { gmail as gmailApi } from "@googleapis/gmail";
import type { OAuth2Client } from "google-auth-library";
import type { GmailClient } from "@/types/gmail";
import { HistoryExpiredError } from "./errors";
import { COST, takeQuota } from "./rate-limit";
import { withRetry } from "./retry";

const statusOf = (error: unknown) => (error as { response?: { status?: number } })?.response?.status;

/** Wraps the official client. It refreshes access tokens itself from the refresh token on `authClient`. */
export function createGmailClient(authClient: OAuth2Client): GmailClient {
  const api = gmailApi({ version: "v1", auth: authClient as never, retry: false, timeout: 30_000 });
  const userId = "me";
  // Every attempt, including retries, is paced against the quota.
  const call = <T>(cost: number, request: () => Promise<T>) =>
    withRetry(async () => {
      await takeQuota(cost);
      return request();
    });

  return {
    async getProfile() {
      const { data } = await call(COST.getProfile, () => api.users.getProfile({ userId }));
      if (!data.emailAddress || !data.historyId) throw new Error("Gmail returned an incomplete profile");
      return { emailAddress: data.emailAddress, historyId: data.historyId };
    },

    async listMessageIds(q, pageToken) {
      const { data } = await call(COST.list, () =>
        api.users.messages.list({ userId, q, pageToken, maxResults: 100, includeSpamTrash: false }),
      );
      return {
        ids: (data.messages ?? []).flatMap((m) => (m.id ? [m.id] : [])),
        nextPageToken: data.nextPageToken ?? undefined,
      };
    },

    async getMessage(id, format) {
      try {
        const { data } = await call(format === "full" ? COST.getFull : COST.getMinimal, () => api.users.messages.get({ userId, id, format }));
        return data;
      } catch (error) {
        if (statusOf(error) === 404) return null;
        throw error;
      }
    },

    async listHistory(startHistoryId, pageToken) {
      try {
        const { data } = await call(COST.history, () =>
          api.users.history.list({
            userId,
            startHistoryId,
            pageToken,
            maxResults: 500,
            historyTypes: ["messageAdded", "messageDeleted", "labelAdded", "labelRemoved"],
          }),
        );
        const ids = new Set<string>();
        for (const h of data.history ?? []) {
          const changes = [
            ...(h.messagesAdded ?? []),
            ...(h.messagesDeleted ?? []),
            ...(h.labelsAdded ?? []),
            ...(h.labelsRemoved ?? []),
          ];
          for (const c of changes) if (c.message?.id) ids.add(c.message.id);
        }
        return {
          messageIds: [...ids],
          historyId: data.historyId ?? startHistoryId,
          nextPageToken: data.nextPageToken ?? undefined,
        };
      } catch (error) {
        if (statusOf(error) === 404) throw new HistoryExpiredError();
        throw error;
      }
    },

    async getBodyData(messageId, id) {
      const { data } = await call(COST.attachment, () => api.users.messages.attachments.get({ userId, messageId, id }));
      return data.data ?? "";
    },
  };
}
