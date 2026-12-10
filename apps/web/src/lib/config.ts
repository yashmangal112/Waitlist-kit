export const SITE_NAME = process.env.NEXT_PUBLIC_SITE_NAME || "waitlist-kit.vercel.app";

/** Public origin of this deployment, e.g. https://waitlist-kit.vercel.app */
export function siteOrigin(req: Request): string {
  const fromEnv = process.env.NEXT_PUBLIC_SITE_URL;
  if (fromEnv) return fromEnv.replace(/\/+$/, "");
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
  const proto = req.headers.get("x-forwarded-proto") ?? "http";
  if (host) return `${proto}://${host}`;
  return new URL(req.url).origin;
}
