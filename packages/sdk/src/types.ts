export type Mode = "test" | "live";

export interface JoinResult {
  ok: true;
  /** true if this email had already joined (joining twice is safe) */
  alreadyJoined: boolean;
  /** 1-based place in line */
  position: number;
  /** "test" or "live", decided by the key you used */
  mode: Mode;
}

export type Metadata = Record<string, string | number | boolean>;

export interface Signup {
  id: string;
  email: string;
  origin: string | null;
  metadata: Metadata | null;
  createdAt: string;
}

export interface ListResult {
  mode: Mode;
  signups: Signup[];
  nextCursor: string | null;
}

export interface Stats {
  mode: Mode;
  total: number;
  last24h: number;
  last7d: number;
  daily: { date: string; count: number }[];
  origins: { origin: string; count: number }[];
}

export interface ProjectInfo {
  role: "admin" | "read";
  project: {
    id: string;
    name: string;
    publicKeys: { test: string; live: string };
    allowedOrigins: string[];
    hasReadKey: boolean;
    createdAt: string;
  };
  totals: { test: number; live: number };
}
