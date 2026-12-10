"use client";
import { useEffect } from "react";

/** /dashboard -> /dashboard/live, carrying the #key fragment along. */
export default function DashboardIndex() {
  useEffect(() => {
    window.location.replace(`/dashboard/live${window.location.hash}`);
  }, []);
  return <div className="wrap"><p className="empty">Opening your dashboard…</p></div>;
}
