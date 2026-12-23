/**
 * Reads the due date out of the words around a deadline phrase. Returns null rather than guessing when
 * there is none. Numeric dates are read day first (10/01 is 10 January). Times are in the server's zone.
 */
const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const DAYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];
const MONTH =
  "(jan|feb|mar|apr|may|june?|july?|aug|sep|sept|oct|nov|dec)(?:uary|ruary|ch|il|ust|tember|ober|ember)?";
const ORDINAL = "(?:st|nd|rd|th)?";

interface Found {
  index: number;
  date: Date;
}

/** Without a year, pick the one that puts the date closest after the email arrived. */
function build(received: Date, day: number, month: number, year?: number): Date | null {
  let y = year === undefined ? received.getFullYear() : year < 100 ? 2000 + year : year;
  let date = new Date(y, month, day, 23, 59);
  if (year === undefined && date.getTime() < received.getTime() - 60 * 86_400_000) date = new Date(++y, month, day, 23, 59);
  // Rejects rollovers such as 31 February.
  return date.getMonth() === month && date.getDate() === day ? date : null;
}

function explicitDates(text: string, received: Date): Found[] {
  const found: Found[] = [];
  const scan = (pattern: string, read: (m: RegExpExecArray) => Date | null) => {
    for (const m of text.matchAll(new RegExp(pattern, "gi"))) {
      const date = read(m as RegExpExecArray);
      if (date) found.push({ index: m.index, date });
    }
  };
  const month = (name: string) => MONTHS.indexOf(name.slice(0, 3).toLowerCase());
  const year = (value?: string) => (value ? Number(value) : undefined);

  scan(`\\b(\\d{1,2})${ORDINAL}[\\s-]+(?:of\\s+)?${MONTH}\\b(?:[\\s,'-]+(20\\d{2}))?`, (m) =>
    build(received, Number(m[1]), month(m[2]!), year(m[3])),
  );
  scan(`\\b${MONTH}\\.?\\s+(\\d{1,2})${ORDINAL}\\b(?!:)(?:[\\s,]+(20\\d{2}))?`, (m) =>
    build(received, Number(m[2]), month(m[1]!), year(m[3])),
  );
  scan("\\b(20\\d{2})-(\\d{2})-(\\d{2})\\b", (m) => build(received, Number(m[3]), Number(m[2]) - 1, Number(m[1])));
  // Dots need a year, so that version numbers like 2.1 are not read as dates.
  scan("(?<![\\d/.-])(\\d{1,2})(?:[/-](\\d{1,2})(?:[/-](\\d{4}|\\d{2}))?|\\.(\\d{1,2})\\.(\\d{4}|\\d{2}))(?![\\d/-])", (m) => {
    const [day, mon] = [Number(m[1]), Number(m[2] ?? m[4])];
    // "2-3 pages" is a range, not a date: a hyphenated pair needs a year.
    if (m[0].includes("-") && !m[3]) return null;
    return build(received, day, mon - 1, year(m[3] ?? m[5]));
  });
  return found.sort((a, b) => a.index - b.index);
}

function relativeDates(text: string, received: Date): Found[] {
  const found: Found[] = [];
  for (const m of text.matchAll(/\b(today|tonight|midnight|tomorrow|(mon|tues?|wednes|thurs?|fri|satur|sun)day)\b/gi)) {
    const word = m[1]!.toLowerCase();
    let ahead = word === "tomorrow" ? 1 : 0;
    if (m[2]) ahead = (DAYS.indexOf(word.slice(0, 3)) - received.getDay() + 7) % 7;
    const date = new Date(received.getFullYear(), received.getMonth(), received.getDate() + ahead, 23, 59);
    found.push({ index: m.index, date });
  }
  return found;
}

/** A clock time written close to the date replaces the end-of-day default. */
function withTime(date: Date, nearby: string): Date {
  const twelve = /\b(1[0-2]|0?[1-9])(?:[:.]([0-5]\d))?\s*([ap])\.?\s?m\b/i.exec(nearby);
  const full = /\b([01]\d|2[0-3]):([0-5]\d)\b/.exec(nearby);
  if (twelve) date.setHours((Number(twelve[1]) % 12) + (twelve[3]!.toLowerCase() === "p" ? 12 : 0), Number(twelve[2] ?? 0));
  else if (full) date.setHours(Number(full[1]), Number(full[2]));
  return date;
}

/** `at` is where the deadline phrase starts within `text`. */
export function dueDateNear(text: string, at: number, received: Date): Date | null {
  const window = text.slice(Math.max(0, at - 60), at + 160);
  const start = Math.min(at, 60);
  let dates = explicitDates(window, received);
  if (!dates.length) dates = relativeDates(window, received);
  if (!dates.length) return null;

  // Normally the first date after the phrase; for extensions, the latest one mentioned.
  const chosen = /\bexten(?:d|ded|sion)\b/i.test(window)
    ? dates.reduce((a, b) => (b.date > a.date ? b : a))
    : (dates.find((d) => d.index >= start) ??
      // A date before the phrase only counts when it is in the same sentence.
      dates.findLast((d) => !/[.!?]\s/.test(window.slice(d.index, start))));
  if (!chosen) return null;
  return withTime(chosen.date, window.slice(Math.max(0, chosen.index - 25), chosen.index + 50));
}
