/** "Jane Doe <jane@x.edu>" → name and address. */
export function parseSender(value: string): { name: string; address: string | null } {
  const match = /^\s*"?(.*?)"?\s*<([^<>]+)>\s*$/.exec(value);
  if (match) return { name: match[1] || match[2]!, address: match[2]! };
  return { name: value || "(unknown sender)", address: null };
}

export function gmailThreadUrl(gmailAddress: string, threadId: string): string {
  return `https://mail.google.com/mail/?authuser=${encodeURIComponent(gmailAddress)}#all/${encodeURIComponent(threadId)}`;
}
