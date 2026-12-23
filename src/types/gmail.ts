import type { gmail_v1 } from "@googleapis/gmail";

export type GmailMessage = gmail_v1.Schema$Message;
export type GmailPart = gmail_v1.Schema$MessagePart;

export interface ParsedAttachment {
  gmailAttachmentId: string | null;
  filename: string;
  mimeType: string;
  size: number;
}

export interface ParsedEmail {
  gmailMessageId: string;
  gmailThreadId: string;
  sender: string;
  recipient: string;
  cc: string | null;
  subject: string | null;
  snippet: string;
  textBody: string | null;
  sanitizedHtmlBody: string | null;
  receivedAt: Date;
  isUnread: boolean;
  hasAttachments: boolean;
  attachments: ParsedAttachment[];
}

export interface HistoryPage {
  /** Every message touched by an add, delete or label change. */
  messageIds: string[];
  historyId: string;
  nextPageToken?: string;
}

/** The only Gmail surface the sync service depends on, so it can be exercised without Google. */
export interface GmailClient {
  getProfile(): Promise<{ emailAddress: string; historyId: string }>;
  listMessageIds(query: string, pageToken?: string): Promise<{ ids: string[]; nextPageToken?: string }>;
  /** Returns null when the message no longer exists. */
  getMessage(id: string, format: "full" | "minimal"): Promise<GmailMessage | null>;
  /** Throws HistoryExpiredError when the cursor is too old. */
  listHistory(startHistoryId: string, pageToken?: string): Promise<HistoryPage>;
  getBodyData(messageId: string, attachmentId: string): Promise<string>;
}
