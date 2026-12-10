import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Dashboard } from "@/components/Dashboard";

export const metadata: Metadata = { title: "Dashboard", robots: { index: false, follow: false } };

export function generateStaticParams() {
  return [{ mode: "live" }, { mode: "test" }];
}

export default async function DashboardPage({ params }: { params: Promise<{ mode: string }> }) {
  const { mode } = await params;
  if (mode !== "live" && mode !== "test") notFound();
  return <Dashboard mode={mode} />;
}
