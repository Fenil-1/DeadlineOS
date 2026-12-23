/** Wraps already-sanitised HTML in a document whose CSP blocks scripts and, by default, remote requests. */
export function frameDocument(sanitizedHtml: string, loadImages: boolean): string {
  const csp = `default-src 'none'; style-src 'unsafe-inline'; img-src data:${loadImages ? " https:" : ""}; form-action 'none'; base-uri 'none'`;
  return `<!doctype html><html><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${csp}"><meta name="referrer" content="no-referrer"><style>html,body{margin:0;padding:0}body{display:flow-root;font:14px/1.6 -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;color:#17171c;background:#fff;overflow-wrap:anywhere}img{max-width:100%;height:auto}pre{white-space:pre-wrap}a{color:#4338ca}</style></head><body>${sanitizedHtml}</body></html>`;
}
