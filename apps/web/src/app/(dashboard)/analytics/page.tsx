import { getAnalyticsSummary } from "@/app/analytics/actions";
import AnalyticsClientView from "./AnalyticsClientView";

export const dynamic = "force-dynamic";

export default async function AnalyticsPage() {
  const summary = await getAnalyticsSummary(7);
  return <AnalyticsClientView initialData={summary} />;
}
