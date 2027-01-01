import { handleComplianceEvidenceGet, handleComplianceEvidenceUpload } from "@/lib/compliance/evidence-upload";
export const dynamic = "force-dynamic";
export const GET = handleComplianceEvidenceGet;
export const POST = handleComplianceEvidenceUpload;
