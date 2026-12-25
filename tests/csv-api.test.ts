import { describe, expect, it } from "vitest";
import { POST } from "../app/api/analyze/route";
import { CsvError, parseListings, toGroupsCsv } from "../lib/csv";
import { DEMO_CSV } from "../lib/demo";
import { analyzeListings } from "../lib/matcher";

const HEADER = "id,seller,brand,category,title,details,price\n";

describe("CSV parsing", () => {
  it("handles quoting, commas and newlines inside values", () => {
    const { listings } = parseListings(`${HEADER}1,S,B,C,"Say ""hi"", now","a\nb","1,299"\n`);
    expect(listings[0]).toMatchObject({ title: 'Say "hi", now', details: "a\nb", price: 1299 });
  });
  it("reports duplicates and unusable rows instead of hiding them", () => {
    const { listings, validation } = parseListings(`${HEADER}1,S,B,C,One,,5\n1,S,B,C,Again,,5\n,S,B,C,No id,,5\n4,S,B,C,,,5\n5,S,B,C,Bad price,,abc\n`);
    expect(listings.map((l) => l.id)).toEqual(["1", "5"]);
    expect(listings[1].price).toBeNull();
    expect(validation).toMatchObject({ totalRows: 5, validRows: 2, excludedRows: 3 });
    expect(validation.issues.map((i) => i.row)).toEqual([2, 3, 4, 5]);
  });
  it.each([["empty", ""], ["header only", HEADER], ["missing columns", "id,title\n1,x\n"]])("rejects %s input", (_, csv) =>
    expect(() => parseListings(csv)).toThrow(CsvError));
});

describe("POST /api/analyze", () => {
  const post = (body: BodyInit, type?: string) =>
    POST(new Request("http://test/api/analyze", { method: "POST", body, headers: type ? { "content-type": type } : {} }));

  it("accepts multipart, JSON and raw CSV with the same result", async () => {
    const form = new FormData();
    form.append("file", new Blob([DEMO_CSV]), "x.csv");
    const responses = await Promise.all([post(form), post(JSON.stringify({ csv: DEMO_CSV }), "application/json"), post(DEMO_CSV, "text/csv")]);
    const bodies = await Promise.all(responses.map((r) => r.json()));
    expect(responses.map((r) => r.status)).toEqual([200, 200, 200]);
    expect(bodies[0].groupsCsv).toBe(bodies[1].groupsCsv);
    expect(bodies[0].groupsCsv).toBe(bodies[2].groupsCsv);
    expect(bodies[0].summary.totalListings).toBe(16);
  });
  it("returns clear errors without internals", async () => {
    expect((await post("id\n1", "text/csv")).status).toBe(422);
    expect((await post("{", "application/json")).status).toBe(400);
    expect((await post("x".repeat(4_000_001), "text/csv")).status).toBe(413);
    const many = HEADER + Array.from({ length: 3001 }, (_, i) => `${i},S,B,C,T,,1`).join("\n");
    expect((await post(many, "text/csv")).status).toBe(413);
  });
});

it("escapes IDs that contain CSV syntax", () => {
  const { listings } = parseListings(`${HEADER}"a,1",S,B,C,One,,5\n`);
  expect(toGroupsCsv(listings, analyzeListings(listings).groups)).toBe('id,group_id\n"a,1",G001\n');
});
