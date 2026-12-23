import type { GmailMessage, GmailPart } from "@/types/gmail";

export const b64 = (value: string | Buffer) => Buffer.from(value).toString("base64url");

export const textPart = (mimeType: string, body: string | Buffer, charset = "UTF-8"): GmailPart => ({
  mimeType,
  headers: [{ name: "Content-Type", value: `${mimeType}; charset="${charset}"` }],
  body: { data: b64(body) },
});

export function message(id: string, options: Partial<GmailMessage> & { subject?: string } = {}): GmailMessage {
  const { subject = `Subject ${id}`, ...rest } = options;
  return {
    id,
    threadId: `thread-${id}`,
    labelIds: ["INBOX", "UNREAD"],
    snippet: "Hello &amp; welcome",
    internalDate: String(Date.now() - 86_400_000),
    payload: {
      mimeType: "text/plain",
      headers: [
        { name: "From", value: "Prof <prof@college.test>" },
        { name: "To", value: "student@example.test" },
        ...(subject ? [{ name: "Subject", value: subject }] : []),
      ],
      body: { data: b64(`Body of ${id}`) },
    },
    ...rest,
  };
}
