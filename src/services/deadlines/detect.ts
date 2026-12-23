import sanitizeHtml from "sanitize-html";
import { dueDateNear } from "./due-date";

/**
 * Rule-based (no AI) check for whether an email is about a deadline, keeping the matching words and the
 * due date if one is written near them.
 */
const DAY = "(?:mon|tues?|wednes|thurs?|fri|satur|sun)day";
const MONTH = "(?:jan|feb|mar|apr|may|june?|july?|aug|sep|sept|oct|nov|dec)(?:uary|ruary|ch|il|ust|tember|ober|ember)?";
const DATE = `(?:\\d{1,2}(?:st|nd|rd|th)?[\\s-]+(?:of\\s+)?${MONTH}\\b|${MONTH}\\s+\\d{1,2}\\b|\\d{1,2}[/.-]\\d{1,2}(?:[/.-]\\d{2,4})?\\b|${DAY}\\b|today\\b|tonight\\b|tomorrow\\b|midnight\\b|\\d{1,2}(?::\\d{2})?\\s*[ap]\\.?m\\b)`;

const RULES = [
  "\\bdead[\\s-]?line\\b",
  "\\bdue\\s+date\\b",
  `\\bdue\\s+(?:(?:on|by|before|at)\\s+)?(?:the\\s+)?${DATE}`,
  "\\blast\\s+(?:date|day)\\s+(?:to|for|of)\\s+\\w*(?:submi|regist|appl|pay|enrol|fill|upload)\\w*",
  "\\blast\\s+date\\s*[:\\-–]",
  `\\b(?:submit|submission|register|registration|apply|upload|pay|enrol|fill)\\w*\\b[^.!?\\n]{0,60}?\\b(?:on\\s+or\\s+before|before|by|till|until|latest\\s+by|closes?\\s+on|ends?\\s+on)\\s+(?:the\\s+)?${DATE}`,
  `\\bon\\s+or\\s+before\\s+(?:the\\s+)?${DATE}`,
].map((rule) => new RegExp(rule, "i"));

const MAX_SCAN = 20_000;

export function detectDeadline(email: {
  subject: string | null;
  snippet: string;
  textBody: string | null;
  sanitizedHtmlBody: string | null;
  receivedAt: Date;
}): { deadlineMatch: string | null; dueAt: Date | null } {
  const body =
    email.textBody ??
    sanitizeHtml((email.sanitizedHtmlBody ?? "").replace(/<(br|\/p|\/div|\/tr|\/li|\/h\d)\b/gi, " <$1"), {
      allowedTags: [],
      allowedAttributes: {},
    });
  let deadlineMatch: string | null = null;
  let dueAt: Date | null = null;
  for (const source of [email.subject ?? "", email.snippet, body.slice(0, MAX_SCAN)]) {
    const text = source.replace(/\s+/g, " ");
    for (const rule of RULES) {
      const match = rule.exec(text);
      if (!match) continue;
      // A little surrounding context so the list can show why the email was picked.
      const from = Math.max(0, match.index - 30);
      const to = match.index + match[0].length + 50;
      deadlineMatch ??= `${from > 0 ? "…" : ""}${text.slice(from, to).trim()}${to < text.length ? "…" : ""}`;
      const due = dueDateNear(text, match.index, email.receivedAt);
      if (due && (!dueAt || due > dueAt)) dueAt = due;
    }
  }
  return { deadlineMatch, dueAt };
}
