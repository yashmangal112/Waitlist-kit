import { createHash, randomBytes } from "node:crypto";

export type Mode = "test" | "live";

const rand = (bytes: number) => randomBytes(bytes).toString("hex");

export const hashKey = (key: string) => createHash("sha256").update(key).digest("hex");

export const newProjectId = () => `prj_${rand(8)}`;
export const newPublicKey = (mode: Mode) => `wl_pk_${mode}_${rand(16)}`;
export const newSecretKey = () => `wl_sk_${rand(24)}`;
export const newReadKey = () => `wl_rk_${rand(24)}`;
/** e.g. wl_rc_3fa9-12bc-77de-0a41-9c3e-55f0 */
export const newRecoveryCode = () => `wl_rc_${rand(12).match(/.{4}/g)!.join("-")}`;

export const normalizeRecoveryCode = (code: string) => code.trim().toLowerCase();

export type ParsedKey =
  | { type: "public"; mode: Mode }
  | { type: "secret" }
  | { type: "read" };

export function parseKey(key: string): ParsedKey | null {
  if (/^wl_pk_test_[a-f0-9]{32}$/.test(key)) return { type: "public", mode: "test" };
  if (/^wl_pk_live_[a-f0-9]{32}$/.test(key)) return { type: "public", mode: "live" };
  if (/^wl_sk_[a-f0-9]{48}$/.test(key)) return { type: "secret" };
  if (/^wl_rk_[a-f0-9]{48}$/.test(key)) return { type: "read" };
  return null;
}
