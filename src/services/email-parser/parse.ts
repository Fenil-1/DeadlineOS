import type { GmailMessage, GmailPart, ParsedAttachment, ParsedEmail } from "@/types/gmail";
import { decodeBase64Url, decodeBytes, decodeHeader } from "./decode";
import { sanitizeEmailHtml } from "./sanitize";

/** Fetches a large body part that Gmail did not inline. */
export type BodyLoader = (attachmentId: string) => Promise<string>;

const MAX_DEPTH = 30;
const MAX_BODY_CHARS = 2_000_000;

/** Postgres rejects NUL characters in text columns. */
const clean = (value: string) => value.replace(/\u0000/g, "");

function header(part: GmailPart | undefined, name: string): string | undefined {
  const found = part?.headers?.find((h) => h.name?.toLowerCase() === name.toLowerCase());
  return found?.value ?? undefined;
}

function collect(part: GmailPart, texts: GmailPart[], htmls: GmailPart[], files: ParsedAttachment[], depth: number) {
  if (depth > MAX_DEPTH) return;
  const mimeType = (part.mimeType ?? "application/octet-stream").toLowerCase();
  const disposition = header(part, "content-disposition")?.trim().toLowerCase() ?? "";
  const filename = part.filename ? decodeHeader(part.filename) : "";

  if (filename || disposition.startsWith("attachment")) {
    files.push({
      gmailAttachmentId: part.body?.attachmentId ?? null,
      filename: clean(filename || "(unnamed attachment)"),
      mimeType: clean(mimeType),
      size: part.body?.size ?? 0,
    });
    return; // never merge an attached message or file into the body
  }
  if (mimeType === "text/plain") texts.push(part);
  else if (mimeType === "text/html") htmls.push(part);
  for (const child of part.parts ?? []) collect(child, texts, htmls, files, depth + 1);
}

async function readPart(part: GmailPart, load: BodyLoader): Promise<string> {
  let data = part.body?.data;
  if (!data && part.body?.attachmentId) data = await load(part.body.attachmentId);
  if (!data) return "";
  const charset = /charset\s*=\s*"?([^";\s]+)/i.exec(header(part, "content-type") ?? "")?.[1];
  return decodeBytes(decodeBase64Url(data), charset);
}

async function readAll(parts: GmailPart[], load: BodyLoader, separator: string): Promise<string | null> {
  const bodies: string[] = [];
  for (const part of parts) bodies.push(await readPart(part, load));
  const joined = clean(bodies.filter(Boolean).join(separator)).slice(0, MAX_BODY_CHARS);
  return joined.trim() ? joined : null;
}

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };

/** Gmail snippets arrive HTML-escaped. */
export function unescapeSnippet(value: string): string {
  return value.replace(/&(#x?[0-9a-f]+|\w+);/gi, (match, code: string) => {
    if (code[0] !== "#") return ENTITIES[code.toLowerCase()] ?? match;
    const point = code[1]?.toLowerCase() === "x" ? parseInt(code.slice(2), 16) : Number(code.slice(1));
    return point >= 0 && point <= 0x10ffff ? String.fromCodePoint(point) : match;
  });
}

export async function parseMessage(message: GmailMessage, load: BodyLoader): Promise<ParsedEmail> {
  const { id, threadId, payload } = message;
  if (!id || !threadId) throw new Error("Gmail message is missing its identifiers");

  const texts: GmailPart[] = [];
  const htmls: GmailPart[] = [];
  const attachments: ParsedAttachment[] = [];
  if (payload) collect(payload, texts, htmls, attachments, 0);

  const read = (name: string) => {
    const value = header(payload, name);
    return value ? clean(decodeHeader(value)).trim() : "";
  };
  const html = await readAll(htmls, load, "<br>");

  // internalDate is when Gmail received the message; the Date header is sender-controlled.
  const internal = Number(message.internalDate);
  const fallback = Date.parse(header(payload, "date") ?? "");
  const receivedAt = new Date(internal > 0 ? internal : Number.isNaN(fallback) ? 0 : fallback);

  return {
    gmailMessageId: id,
    gmailThreadId: threadId,
    sender: read("from"),
    recipient: read("to"),
    cc: read("cc") || null,
    subject: read("subject") || null,
    snippet: clean(unescapeSnippet(message.snippet ?? "")),
    textBody: await readAll(texts, load, "\n\n"),
    sanitizedHtmlBody: html ? sanitizeEmailHtml(html) || null : null,
    receivedAt,
    isUnread: message.labelIds?.includes("UNREAD") ?? false,
    hasAttachments: attachments.length > 0,
    attachments,
  };
}
