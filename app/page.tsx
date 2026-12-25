import { existsSync } from "node:fs";
import { join } from "node:path";
import { Dashboard } from "@/components/dashboard";

export default function Page() {
  // Checked at build time: deployments made without the private dataset simply do not offer it.
  const hasAssessmentData = existsSync(join(process.cwd(), "data", "listings.csv"));
  return <Dashboard hasAssessmentData={hasAssessmentData} />;
}
