import { NextRequest } from "next/server";
import { runIncidentAgent } from "@/lib/agent";
import { getRoleFromHeader, hasPermission } from "@/lib/rbac";
import { appendAuditEntry } from "@/lib/audit";
import { AgentEvent, AuditEntry, ToolCall } from "@/types";
import { v4 as uuidv4 } from "uuid";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  const role = getRoleFromHeader(request);

  if (!hasPermission(role, "investigate")) {
    return new Response(JSON.stringify({ error: "Forbidden" }), {
      status: 403,
      headers: { "Content-Type": "application/json" },
    });
  }

  const body = await request.json().catch(() => ({}));
  const incident = typeof body.incident === "string" ? body.incident.trim() : "";

  if (!incident) {
    return new Response(
      JSON.stringify({ error: "incident description is required" }),
      { status: 400, headers: { "Content-Type": "application/json" } }
    );
  }

  const encoder = new TextEncoder();
  const auditId = uuidv4();
  const toolCalls: ToolCall[] = [];
  let pendingTool: Partial<ToolCall> | null = null;

  const stream = new ReadableStream({
    async start(controller) {
      const send = (event: AgentEvent) => {
        controller.enqueue(
          encoder.encode(`data: ${JSON.stringify(event)}\n\n`)
        );
      };

      try {
        for await (const event of runIncidentAgent(incident)) {
          send(event);

          if (event.type === "tool_call_start") {
            pendingTool = {
              id: uuidv4(),
              tool: event.tool,
              server: event.server,
              input: event.input,
              timestamp: event.timestamp,
            };
          }

          if (event.type === "tool_call_end" && pendingTool) {
            toolCalls.push({
              ...pendingTool,
              output: event.output,
              duration_ms: event.duration_ms ?? 0,
            } as ToolCall);
            pendingTool = null;
          }

          if (event.type === "final_answer") {
            const entry: AuditEntry = {
              id: auditId,
              timestamp: new Date().toISOString(),
              role,
              incident_description: incident,
              tool_calls: toolCalls,
              result: event.result,
            };
            appendAuditEntry(entry);
          }
        }
      } catch (err) {
        const errorEvent: AgentEvent = {
          type: "error",
          message: err instanceof Error ? err.message : "Agent failed",
          timestamp: new Date().toISOString(),
        };
        send(errorEvent);
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache",
      Connection: "keep-alive",
    },
  });
}
