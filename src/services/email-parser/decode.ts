/** Decodes bytes using the declared charset, preferring UTF-8 when the bytes are valid UTF-8. */
export function decodeBytes(bytes: Uint8Array, charset = "utf-8"): string {
  const label = charset.trim().toLowerCase();
  // ISO-2022 is 7-bit, so it would always "validate" as UTF-8.
  if (!label.startsWith("iso-2022")) {
    try {
      return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    } catch {
      // fall through to the declared charset
    }
  }
  try {
    return new TextDecoder(label).decode(bytes);
  } catch {
    return new TextDecoder("utf-8").decode(bytes);
  }
}

export function decodeBase64Url(data: string): Buffer {
  return Buffer.from(data, "base64url");
}

/** RFC 2047 encoded words, e.g. =?UTF-8?B?...?= */
export function decodeHeader(value: string): string {
  return value
    .replace(/(\?=)\s+(?==\?)/g, "$1")
    .replace(/=\?([^?*]+)(?:\*[^?]*)?\?([bq])\?([^?]*)\?=/gi, (_match, charset, encoding, text: string) => {
      const bytes =
        encoding.toLowerCase() === "b"
          ? Buffer.from(text, "base64")
          : Buffer.from(
              text.replace(/_/g, " ").replace(/=([0-9a-f]{2})/gi, (_m, hex) => String.fromCharCode(parseInt(hex, 16))),
              "latin1",
            );
      return decodeBytes(bytes, charset);
    });
}
