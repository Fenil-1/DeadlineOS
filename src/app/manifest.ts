import type { MetadataRoute } from "next";

// Lets phones install the app. There is deliberately no service worker: private email is never cached offline.
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "DeadlineOS",
    short_name: "DeadlineOS",
    description: "Personal academic deadline manager",
    start_url: "/dashboard",
    scope: "/",
    display: "standalone",
    background_color: "#f7f7f8",
    theme_color: "#ffffff",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      // Android crops maskable icons to a circle or squircle, so this one has wider margins.
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
