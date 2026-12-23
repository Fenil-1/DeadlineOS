import { describe, expect, it } from "vitest";
import { detectDeadline } from "@/services/deadlines/detect";
import { deadlineState } from "@/services/deadlines/status";
import { parseMessage } from "@/services/email-parser/parse";
import { sanitizeEmailHtml } from "@/services/email-parser/sanitize";
import { b64, message, textPart } from "./fixtures";

const noLoad = async () => {
  throw new Error("unexpected body load");
};

describe("parseMessage", () => {
  it("walks nested multipart mail and records attachment metadata only", async () => {
    const parsed = await parseMessage(
      message("m1", {
        payload: {
          mimeType: "multipart/mixed",
          headers: [
            { name: "From", value: "=?UTF-8?B?UHJvZsOp?= <p@college.test>" },
            { name: "Cc", value: "ta@college.test" },
          ],
          parts: [
            {
              mimeType: "multipart/alternative",
              parts: [textPart("text/plain", "plain ✓"), textPart("text/html", "<p>rich ✓</p>")],
            },
            { mimeType: "application/pdf", filename: "syllabus.pdf", body: { attachmentId: "a1", size: 1234 } },
          ],
        },
      }),
      noLoad,
    );
    expect(parsed).toMatchObject({
      sender: "Profé <p@college.test>",
      cc: "ta@college.test",
      subject: null,
      recipient: "",
      textBody: "plain ✓",
      sanitizedHtmlBody: "<p>rich ✓</p>",
      snippet: "Hello & welcome",
      isUnread: true,
      hasAttachments: true,
      attachments: [{ gmailAttachmentId: "a1", filename: "syllabus.pdf", mimeType: "application/pdf", size: 1234 }],
    });
  });

  it("decodes declared charsets and strips NUL characters", async () => {
    const latin = await parseMessage(
      message("m2", { payload: textPart("text/plain", Buffer.from("caf\xe9\x00", "latin1"), "ISO-8859-1") }),
      noLoad,
    );
    expect(latin.textBody).toBe("café");
    expect(latin.sanitizedHtmlBody).toBeNull();
  });

  it("loads large bodies Gmail did not inline, and survives an empty payload", async () => {
    const big = await parseMessage(
      message("m3", { payload: { mimeType: "text/html", body: { attachmentId: "body-1" } } }),
      async (id) => b64(`<b>${id}</b>`),
    );
    expect(big.sanitizedHtmlBody).toBe("<b>body-1</b>");
    const empty = await parseMessage(message("m4", { payload: undefined }), noLoad);
    expect(empty).toMatchObject({ textBody: null, sender: "", hasAttachments: false });
  });

  it("uses Gmail's received time, not the sender's Date header", async () => {
    const parsed = await parseMessage(message("m5", { internalDate: "1700000000000" }), noLoad);
    expect(parsed.receivedAt.getTime()).toBe(1700000000000);
  });
});

describe("detectDeadline", () => {
  const found = (textBody: string, subject: string | null = null) =>
    detectDeadline({ subject, snippet: "", textBody, sanitizedHtmlBody: null, receivedAt: new Date() })
      .deadlineMatch !== null;

  it("flags deadline wording", () => {
    for (const text of [
      "The deadline for the project is near",
      "Assignment 2 is due on Friday",
      "Due: see portal. Due date 5 Jan",
      "Last date to register is coming",
      "Submit your report by 12 January",
      "Upload the file before 11:59 pm",
      "Fees must be paid on or before 10/01/2027",
    ]) expect(found(text), text).toBe(true);
    expect(found("hello", "Deadline extended")).toBe(true);
  });

  it("ignores ordinary mail", () => {
    for (const text of [
      "Class was cancelled due to rain",
      "Thanks for your submission",
      "Lunch by the lake on Friday",
      "We will submit our findings to the committee",
    ]) expect(found(text), text).toBe(false);
  });

  it("reads HTML-only mail", () => {
    const { deadlineMatch } = detectDeadline({
      receivedAt: new Date(),
      subject: null,
      snippet: "",
      textBody: null,
      sanitizedHtmlBody: "<p>Project</p><p><b>Deadline</b>: Monday</p>",
    });
    expect(deadlineMatch).toContain("Deadline: Monday");
  });
});

describe("due dates", () => {
  const received = new Date(2026, 11, 21, 10, 0); // Monday 21 December 2026
  const due = (textBody: string) => {
    const { dueAt } = detectDeadline({ subject: null, snippet: "", textBody, sanitizedHtmlBody: null, receivedAt: received });
    return dueAt && [dueAt.getFullYear(), dueAt.getMonth() + 1, dueAt.getDate(), dueAt.getHours()];
  };

  it("reads common formats, rolling into next year", () => {
    expect(due("Deadline: 28th December")).toEqual([2026, 12, 28, 23]);
    expect(due("Submit the form by 5 Jan")).toEqual([2027, 1, 5, 23]);
    expect(due("Last date to apply: January 10, 2027")).toEqual([2027, 1, 10, 23]);
    expect(due("The due date is 10/01/2027")).toEqual([2027, 1, 10, 23]);
    expect(due("Assignment due on Friday at 5 pm")).toEqual([2026, 12, 25, 17]);
    expect(due("Submit your work by tomorrow")).toEqual([2026, 12, 22, 23]);
  });

  it("takes the deadline, not a later event, unless it was extended", () => {
    expect(due("Register by 24 December for the event on 20 January")).toEqual([2026, 12, 24, 23]);
    expect(due("Deadline extended from 22 December to 30 December")).toEqual([2026, 12, 30, 23]);
  });

  it("accepts a date written before the phrase in the same sentence", () => {
    expect(due("28 December is the deadline")).toEqual([2026, 12, 28, 23]);
  });

  it("returns nothing rather than guessing", () => {
    expect(due("The deadline will be announced")).toBeNull();
    expect(due("Deadline for the 2-3 page report is soon")).toBeNull();
    expect(due("Deadline: 31 February")).toBeNull();
    expect(due("Certificates start on March 15, 2027. They moved the deadline from 2029 to 2027.")).toBeNull();
  });

  it("classifies against the current time", () => {
    const now = new Date(2026, 11, 23);
    expect(deadlineState(new Date(2026, 11, 22), now)).toBe("finished");
    expect(deadlineState(new Date(2026, 11, 24), now)).toBe("remaining");
    expect(deadlineState(null, now)).toBe("unknown");
  });
});

describe("sanitizeEmailHtml", () => {
  it("drops relative URLs, which would point back at this application", () => {
    const out = sanitizeEmailHtml('<a href="/settings">a</a><img src="/api/emails"><img src="x.png">');
    expect(out).not.toMatch(/href=|<img/);
  });

  it("removes active and interactive content", () => {
    const out = sanitizeEmailHtml(
      `<script>alert(1)</script><style>a{}</style><meta http-equiv="refresh" content="0"><iframe src="https://x"></iframe>
       <form action="https://evil"><input name="p"><button>Go</button></form><svg onload="x()"></svg>
       <img src="x.png" onerror="alert(1)"><img src="cid:abc"><a href="javascript:alert(1)">a</a>
       <a href="https://ok.test" onclick="x()">ok</a>`,
    );
    expect(out).not.toMatch(/script|<style|<meta|iframe|<form|<input|<button|<svg|onerror|onclick|onload|javascript:|cid:/i);
    expect(out).toContain('href="https://ok.test"');
    expect(out).toContain('rel="noopener noreferrer nofollow"');
  });
});
