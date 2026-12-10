"use client";
import { useCallback, useEffect, useState } from "react";

const SESSION = "wl_key";
const SAVED = "wl_key_saved";
const KEY_RE = /(wl_(?:sk|rk)_[a-f0-9]{48})/;

export const isOwnerKey = (k: string) => /^wl_(sk|rk)_[a-f0-9]{48}$/.test(k);

/**
 * Reads the secret/read-only key from the URL fragment (#wl_sk_...), which browsers never send
 * to any server, removes it from the address bar, and keeps it in sessionStorage.
 * "Remember on this device" additionally keeps it in localStorage.
 */
export function useKey() {
  const [key, setKeyState] = useState<string | null>(null);
  const [remembered, setRemembered] = useState(false);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let found: string | null = null;
    const fromHash = window.location.hash.match(KEY_RE)?.[1];
    const saved = safeGet(localStorage, SAVED);
    if (fromHash) {
      found = fromHash;
      history.replaceState(null, "", window.location.pathname + window.location.search);
      safeSet(sessionStorage, SESSION, fromHash);
      if (saved) safeSet(localStorage, SAVED, fromHash);
    } else {
      found = safeGet(sessionStorage, SESSION) ?? saved;
    }
    setKeyState(found);
    setRemembered(Boolean(saved));
    setReady(true);
  }, []);

  const setKey = useCallback((k: string, remember: boolean) => {
    safeSet(sessionStorage, SESSION, k);
    if (remember) safeSet(localStorage, SAVED, k);
    else safeRemove(localStorage, SAVED);
    setRemembered(remember);
    setKeyState(k);
  }, []);

  const clear = useCallback(() => {
    safeRemove(sessionStorage, SESSION);
    safeRemove(localStorage, SAVED);
    setRemembered(false);
    setKeyState(null);
  }, []);

  return { key, ready, remembered, setKey, clear };
}

function safeGet(s: Storage, k: string) { try { return s.getItem(k); } catch { return null; } }
function safeSet(s: Storage, k: string, v: string) { try { s.setItem(k, v); } catch { /* private mode */ } }
function safeRemove(s: Storage, k: string) { try { s.removeItem(k); } catch { /* ignore */ } }
