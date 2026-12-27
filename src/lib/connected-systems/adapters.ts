import type { ConnectPayload, ConnectorDef, SyncLog, SyncSchedule } from "./types";
import { getConnectorById } from "./catalog";

export function validateConnectPayload(
  payload: ConnectPayload,
  connector?: ConnectorDef
): { ok: true } | { ok: false; message: string } {
  const def = connector ?? getConnectorById(payload.connectorId);
  if (!def) return { ok: false, message: "Unknown connector." };
  if (!payload.connectionName?.trim()) {
    return { ok: false, message: "Connection name is required." };
  }
  if (payload.authenticationType === "api_key" && !payload.apiKey?.trim()) {
    return { ok: false, message: "API key is required for this auth method." };
  }
  if (payload.authenticationType === "client_secret" && !payload.clientSecret?.trim()) {
    return { ok: false, message: "Client secret is required for this auth method." };
  }
  if (payload.authenticationType === "oauth" && !payload.endpoint?.trim()) {
    return { ok: false, message: "OAuth authorization endpoint is required." };
  }
  return { ok: true };
}

export function runConnectorTest(
  payload: ConnectPayload
): { ok: boolean; message: string; latencyMs: number } {
  const connector = getConnectorById(payload.connectorId);
  const validation = validateConnectPayload(payload, connector);
  if (!validation.ok) {
    return { ok: false, message: validation.message, latencyMs: 0 };
  }
  return {ok:false,message:"Configuration fields are valid, but this connector has no live connectivity adapter. No external system was contacted.",latencyMs:0};
}

export function runConnectorSync(input: {
  connectionId: string;
  connectorId: string;
  connectorName: string;
  connectorType: string;
  schedule: SyncSchedule;
}): {
  log: Omit<SyncLog, "id" | "createdAt"> & { createdAt?: string };
  health: "healthy" | "warning";
  lastSync: string;
  nextSync: string | null;
  diagnostic: string;
} {
  const now=new Date().toISOString();
  const diagnostic=input.connectorName+": live data extraction is not implemented. No records imported.";
  return {log:{connectionId:input.connectionId,importedRecords:0,failedRecords:0,durationMs:0,status:"warning",log:diagnostic},health:"warning",lastSync:now,nextSync:null,diagnostic};
}

export function defaultEndpointFor(connectorId: string): string {
  return `https://api.${connectorId.replace(/_/g, "-")}.example.com/v1`;
}
