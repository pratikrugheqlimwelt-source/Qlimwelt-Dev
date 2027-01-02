import type { Metadata } from "next";
import { PreviewDashboard } from "@/components/dashboard/pages/preview-dashboard";
export const metadata:Metadata={title:"Qlimwelt | Live connectors — Beta Testing",robots:{index:false,follow:false}};
export default function Page(){return <PreviewDashboard section="connections"/>;}
