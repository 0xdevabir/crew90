import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Crew90: Schengen day planning for crews", template: "%s | Crew90" },
  description:
    "Plan European jobs for a non-EU crew. See who runs out of Schengen days, on which date, and who can go instead.",
};

export const viewport: Viewport = { themeColor: "#edf1f0" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-GB">
      <body className="min-h-dvh">
        <a href="#main" className="btn btn-main sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-50">
          Skip to content
        </a>
        {children}
      </body>
    </html>
  );
}
