import { FileSpreadsheet, Upload } from "lucide-react";

export type Source =
  | { kind: "assessment"; name: string }
  | { kind: "demo"; name: string }
  | { kind: "upload"; name: string; file: File };

export function DatasetPicker({ source, hasAssessmentData, disabled, onChange }: {
  source: Source; hasAssessmentData: boolean; disabled: boolean; onChange: (s: Source) => void;
}) {
  const option = (kind: "assessment" | "demo", name: string) => (
    <button className={`btn ${source.kind === kind ? "border-indigo-700 text-indigo-700" : ""}`} aria-pressed={source.kind === kind}
      disabled={disabled} onClick={() => onChange({ kind, name })}>
      <FileSpreadsheet size={16} aria-hidden /> {name}
    </button>
  );
  return (
    <div className="flex flex-wrap items-center gap-2">
      {hasAssessmentData && option("assessment", "Assessment dataset")}
      {option("demo", "Synthetic demo data")}
      <label className={`btn focus-within:outline-2 focus-within:outline-indigo-600 ${source.kind === "upload" ? "border-indigo-700 text-indigo-700" : ""} ${disabled ? "pointer-events-none opacity-50" : "cursor-pointer"}`}>
        <Upload size={16} aria-hidden />
        <span className="max-w-56 truncate">{source.kind === "upload" ? source.name : "Upload CSV"}</span>
        <input type="file" accept=".csv,text/csv" className="sr-only" disabled={disabled}
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) onChange({ kind: "upload", name: file.name, file });
            e.target.value = "";
          }} />
      </label>
    </div>
  );
}
