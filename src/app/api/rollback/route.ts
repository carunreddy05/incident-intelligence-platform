import { NextRequest } from "next/server";
import { getRoleFromHeader, hasPermission } from "@/lib/rbac";
import { appendAuditEntry } from "@/lib/audit";
import { v4 as uuidv4 } from "uuid";

export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  const role = getRoleFromHeader(request);

  if (!hasPermission(role, "approve_rollback")) {
    return new Response(
      JSON.stringify({
        error: "Only admin can approve rollback. Current role: " + role,
      }),
      { status: 403, headers: { "Content-Type": "application/json" } }
    );
  }

  const body = await request.json().catch(() => ({}));
  const { service, target_version, incident_id } = body as {
    service?: string;
    target_version?: string;
    incident_id?: string;
  };

  if (!service || !target_version) {
    return new Response(
      JSON.stringify({ error: "service and target_version required" }),
      { status: 400, headers: { "Content-Type": "application/json" } }
    );
  }

  appendAuditEntry({
    id: uuidv4(),
    timestamp: new Date().toISOString(),
    role,
    incident_description: `Rollback approved for ${service} to ${target_version}`,
    tool_calls: [],
    action_taken: `ROLLBACK_APPROVED: ${service}@${target_version} (incident: ${incident_id ?? "unknown"})`,
  });

  return new Response(
    JSON.stringify({
      success: true,
      message: `Rollback of ${service} to ${target_version} has been approved and queued.`,
      job_id: uuidv4(),
      estimated_duration: "3–5 minutes",
      initiated_by: role,
    }),
    { status: 200, headers: { "Content-Type": "application/json" } }
  );
}
