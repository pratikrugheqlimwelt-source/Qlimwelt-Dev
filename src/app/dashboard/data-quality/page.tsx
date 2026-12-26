import { RiskMonitorPage } from "@/components/dashboard/pages/risk-monitor-page";

/** Backward-compatible record-level view; uses recorded quality rather than synthetic scores. */
export default function Page() { return <RiskMonitorPage qualityView />; }
