import type { Metadata } from "next";
import { PreviewDashboard } from "@/components/dashboard/pages/preview-dashboard";
export const metadata:Metadata={title:"Qlimwelt | Data Hub preview",robots:{index:false,follow:false}};
export default function Page(){return <PreviewDashboard section="data-hub"/>;}
