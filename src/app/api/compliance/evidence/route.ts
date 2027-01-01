import { handleComplianceEvidenceGet, handleComplianceEvidenceUpload, handleComplianceEvidenceDelete } from "@/lib/compliance/evidence-upload";
export const dynamic = "force-dynamic";
export const GET = handleComplianceEvidenceGet;
export const POST = handleComplianceEvidenceUpload;

export const DELETE = handleComplianceEvidenceDelete;
