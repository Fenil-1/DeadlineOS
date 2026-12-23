"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { frameDocument } from "./frame-document";

export function EmailBody({ html, text }: { html: string | null; text: string | null }) {
  const [view, setView] = useState<"html" | "text">(html ? "html" : "text");
  const [loadImages, setLoadImages] = useState(false);
  const [height, setHeight] = useState(240);
  const frame = useRef<HTMLIFrameElement>(null);

  const measure = useCallback(() => {
    // The body, not the root element: the root is never shorter than the frame, so it could not shrink.
    const root = frame.current?.contentDocument?.body;
    if (root) setHeight(Math.min(Math.max(root.scrollHeight, 80), 20_000));
  }, []);
  useEffect(() => {
    const timer = setTimeout(measure, 100);
    window.addEventListener("resize", measure);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("resize", measure);
    };
  }, [measure, view, loadImages]);

  const hasRemoteImages = Boolean(html && /<img[^>]+src="https?:|url\(\s*['"]?https?:/i.test(html));

  return (
    <div>
      {html && (text || (hasRemoteImages && !loadImages)) && (
        <div className="mb-3 flex flex-wrap items-center justify-end gap-2">
          {view === "html" && hasRemoteImages && !loadImages && (
            <>
              <p className="mr-auto text-sm text-muted">Remote images are blocked to prevent tracking.</p>
              <Button variant="secondary" onClick={() => setLoadImages(true)}>
                Load images
              </Button>
            </>
          )}
          {text && (
            <Button variant="secondary" onClick={() => setView(view === "html" ? "text" : "html")}>
              {view === "html" ? "Plain text" : "Formatted"}
            </Button>
          )}
        </div>
      )}
      {view === "html" && html ? (
        // No allow-scripts and no allow-forms. allow-same-origin only lets us measure the height.
        <iframe
          ref={frame}
          title="Email content"
          sandbox="allow-same-origin allow-popups allow-popups-to-escape-sandbox"
          referrerPolicy="no-referrer"
          srcDoc={frameDocument(html, loadImages)}
          onLoad={measure}
          style={{ height }}
          className="w-full border-0"
        />
      ) : text ? (
        <pre className="font-sans text-sm leading-relaxed whitespace-pre-wrap [overflow-wrap:anywhere]">{text}</pre>
      ) : (
        <p className="text-sm text-muted">This email has no readable content.</p>
      )}
    </div>
  );
}
