import sanitizeHtml from "sanitize-html";

const ABSOLUTE_LINK = /^\s*(https?:|mailto:)/i;
const ABSOLUTE_IMAGE = /^\s*(https?:|data:image\/)/i;

/**
 * Allow-list sanitiser. Scripts, forms, frames, <style>, <meta>, <link> and event handlers are all dropped
 * because they are not listed. Output is additionally rendered inside a sandboxed iframe.
 */
export function sanitizeEmailHtml(html: string): string {
  return sanitizeHtml(html, {
    allowedTags: [
      ...sanitizeHtml.defaults.allowedTags,
      "img",
      "center",
      "font",
      "del",
      "ins",
      "h1",
      "h2",
    ],
    allowedAttributes: {
      "*": ["style", "align", "valign", "bgcolor", "width", "height", "dir", "lang", "title"],
      a: ["href", "name", "target", "rel"],
      img: ["src", "alt"],
      font: ["color", "face", "size"],
      table: ["border", "cellpadding", "cellspacing"],
      td: ["colspan", "rowspan", "nowrap"],
      th: ["colspan", "rowspan", "nowrap"],
      ol: ["start", "type"],
    },
    allowedSchemes: ["http", "https", "mailto"],
    allowedSchemesByTag: { img: ["http", "https", "data"] },
    allowProtocolRelative: false,
    transformTags: {
      // Relative URLs would resolve against this application, so only absolute ones survive.
      a: (tagName, { href, ...attribs }) => ({
        tagName,
        attribs: {
          ...attribs,
          ...(href && ABSOLUTE_LINK.test(href) ? { href } : {}),
          target: "_blank",
          rel: "noopener noreferrer nofollow",
        },
      }),
    },
    // cid: images reference attachments, which Stage 1 does not download.
    exclusiveFilter: (frame) => frame.tag === "img" && !ABSOLUTE_IMAGE.test(frame.attribs.src ?? ""),
  });
}
