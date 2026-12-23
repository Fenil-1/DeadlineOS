import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "DeadlineOS", template: "%s · DeadlineOS" },
  description: "Personal academic deadline manager",
  robots: { index: false, follow: false },
  appleWebApp: { capable: true, title: "DeadlineOS", statusBarStyle: "default" },
};

export const viewport: Viewport = { width: "device-width", initialScale: 1, viewportFit: "cover", themeColor: "#ffffff" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
