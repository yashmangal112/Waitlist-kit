import { exportSignups } from "@/lib/export";
import { handle } from "@/lib/http";

export const dynamic = "force-dynamic";

export const GET = handle((req) => exportSignups(req, "json"));
