import { CONFIG } from "@/lib/config";
import { CsvError, parseListings, toGroupsCsv } from "@/lib/csv";
import { analyzeListings, InputLimitError } from "@/lib/matcher";
import type { AnalyzeResponse } from "@/lib/types";

export const runtime = "nodejs";
export const maxDuration = 60;

/** Vercel rejects bodies above 4.5 MB, so refuse slightly earlier with a clear message. */
const MAX_BYTES = 4_000_000;

const fail = (status: number, error: string) => Response.json({ error }, { status });

/** Accepts multipart form data (field "file"), JSON {"csv": "..."}, or a raw text/csv body. */
async function readCsv(request: Request): Promise<string> {
  const type = request.headers.get("content-type") ?? "";
  if (type.includes("multipart/form-data")) {
    const file = (await request.formData()).get("file");
    if (!(file instanceof File)) throw new CsvError('Attach the CSV in a form field named "file".');
    return file.text();
  }
  if (type.includes("application/json")) {
    const body: unknown = await request.json();
    const csv = body && typeof body === "object" && "csv" in body ? body.csv : undefined;
    if (typeof csv !== "string") throw new CsvError('Send JSON with a "csv" string.');
    return csv;
  }
  return request.text();
}

export async function POST(request: Request) {
  if (Number(request.headers.get("content-length") ?? 0) > MAX_BYTES) return fail(413, "The file is larger than 4 MB.");
  let csv: string;
  try {
    csv = await readCsv(request);
  } catch (error) {
    return fail(400, error instanceof CsvError ? error.message : "The request body could not be read.");
  }
  if (Buffer.byteLength(csv) > MAX_BYTES) return fail(413, "The file is larger than 4 MB.");

  try {
    const { listings, validation } = parseListings(csv);
    if (listings.length > CONFIG.maxRows) {
      return fail(413, `This prototype handles up to ${CONFIG.maxRows.toLocaleString("en-IN")} listings per file.`);
    }
    const analysis = analyzeListings(listings);
    const body: AnalyzeResponse = { ...analysis, validation, groupsCsv: toGroupsCsv(listings, analysis.groups) };
    return Response.json(body);
  } catch (error) {
    if (error instanceof CsvError) return fail(422, error.message);
    if (error instanceof InputLimitError) return fail(413, error.message);
    console.error("Analysis failed", error);
    return fail(500, "The analysis failed unexpectedly. Please try again.");
  }
}
