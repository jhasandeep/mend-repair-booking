import "@fontsource-variable/inter";
import "./globals.css";
import type { Metadata, Viewport } from "next";
import Link from "next/link";
import { SkipLink } from "../components/skip-link.tsx";

export const metadata: Metadata = {
  title: "Mend — book a phone or laptop diagnosis",
  description: "See open repair appointments first, then book in under a minute. A fictional shop.",
  robots: { index: false },
};

export const viewport: Viewport = { themeColor: "#ffffff" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" data-scroll-behavior="smooth">
      <body>
        <SkipLink />
        <header className="site-header">
          <div className="container">
            <Link href="/" className="wordmark">
              <span className="logo" aria-hidden="true">
                <svg viewBox="0 0 24 24" width="18" height="18">
                  <path
                    d="M5 17V8l7 6 7-6v9"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.6"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </span>
              Mend
            </Link>
          </div>
        </header>
        <main id="main" className="container" tabIndex={-1}>
          {children}
        </main>
        <footer className="site-footer">
          <p className="container">
            Mend is a fictional business built for an assessment. Please use made-up contact details.
          </p>
        </footer>
      </body>
    </html>
  );
}
