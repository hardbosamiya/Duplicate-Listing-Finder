import { readFile } from "node:fs/promises";
import { join } from "node:path";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Serves the bundled assessment CSV when this build includes it. */
export async function GET() {
  try {
    const csv = await readFile(join(process.cwd(), "data", "listings.csv"), "utf8");
    return new Response(csv, { headers: { "content-type": "text/csv; charset=utf-8" } });
  } catch {
    return Response.json({ error: "The assessment dataset is not bundled with this deployment." }, { status: 404 });
  }
}
