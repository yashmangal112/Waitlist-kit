import type { Metadata, Viewport } from "next";
import Link from "next/link";
import { SITE_NAME } from "@/lib/config";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: `${SITE_NAME}: a waitlist in three lines`, template: `%s · ${SITE_NAME}` },
  description: "Add a waitlist to any website with one npm package. Signups collect on one page you can search and export. No backend, no mail setup.",
};
export const viewport: Viewport = { width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <header className="site-header">
          <div className="wrap">
            <Link href="/" className="brand">{SITE_NAME}</Link>
            <nav className="site-nav" aria-label="Main">
              <Link href="/docs">Docs</Link>
              <Link href="/dashboard">Dashboard</Link>
              <Link href="/recover">Recover</Link>
            </nav>
          </div>
        </header>
        <main>{children}</main>
        <footer className="site-footer">
          <div className="wrap">
            <span>{SITE_NAME} is open source. Use the hosted version or run your own.</span>
            <span><Link href="/docs">API reference</Link></span>
          </div>
        </footer>
      </body>
    </html>
  );
}
