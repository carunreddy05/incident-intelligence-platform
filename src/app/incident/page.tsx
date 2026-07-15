"use client";

import { useState } from "react";
import { AgentEvent, Role, TimelineItem, TriageResult } from "@/types";
import { RoleSelector } from "@/components/RoleSelector";
import { ToolCallTimeline } from "@/components/ToolCallTimeline";
import { TriageResultCard } from "@/components/TriageResultCard";

type Status = "idle" | "running" | "done" | "error";

const SAMPLE_INCIDENTS = [
  "payment-service is experiencing high error rates and slow response times. Users are reporting checkout failures in the last 30 minutes.",
  "The API gateway is returning 502 errors intermittently. Downstream payment processing seems affected.",
  "Users can't complete purchases — payments are timing out. This started around 45 minutes ago.",
];

export default function IncidentPage() {
  const [role, setRole] = useState<Role>("developer");
  const [incident, setIncident] = useState("");
  const [status, setStatus] = useState<Status>("idle");
  const [thinkingMessage, setThinkingMessage] = useState<string>("");
  const [timelineItems, setTimelineItems] = useState<TimelineItem[]>([]);
  const [result, setResult] = useState<TriageResult | null>(null);
  const [errorMessage, setErrorMessage] = useState<string>("");

  const isRunning = status === "running";

  function resetState() {
    setStatus("idle");
    setThinkingMessage("");
    setTimelineItems([]);
    setResult(null);
    setErrorMessage("");
  }

  async function handleInvestigate() {
    if (!incident.trim() || isRunning) return;

    resetState();
    setStatus("running");

    try {
      const response = await fetch("/api/investigate", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Role": role,
        },
        body: JSON.stringify({ incident }),
      });

      if (!response.ok || !response.body) {
        throw new Error(`HTTP ${response.status}: ${await response.text()}`);
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const chunks = buffer.split("\n\n");
        buffer = chunks.pop() ?? "";

        for (const chunk of chunks) {
          if (!chunk.startsWith("data: ")) continue;
          try {
            const event = JSON.parse(chunk.slice(6)) as AgentEvent;
            handleEvent(event);
          } catch {
            // skip malformed SSE chunk
          }
        }
      }

      // process any remaining buffered data
      if (buffer.startsWith("data: ")) {
        try {
          const event = JSON.parse(buffer.slice(6)) as AgentEvent;
          handleEvent(event);
        } catch {
          // ignore
        }
      }
    } catch (err) {
      setStatus("error");
      setErrorMessage(err instanceof Error ? err.message : "Unknown error");
    }
  }

  function handleEvent(event: AgentEvent) {
    switch (event.type) {
      case "thinking":
        setThinkingMessage(event.message ?? "");
        break;

      case "tool_call_start":
        setThinkingMessage("");
        setTimelineItems((prev) => [
          ...prev,
          {
            id: `${event.tool}-${event.timestamp}`,
            tool: event.tool!,
            server: event.server!,
            input: event.input ?? {},
            status: "running",
            timestamp: event.timestamp,
          },
        ]);
        break;

      case "tool_call_end":
        setTimelineItems((prev) => {
          const updated = [...prev];
          for (let i = updated.length - 1; i >= 0; i--) {
            if (updated[i].status === "running") {
              updated[i] = {
                ...updated[i],
                output: event.output,
                status: "done",
                duration_ms: event.duration_ms,
              };
              break;
            }
          }
          return updated;
        });
        break;

      case "final_answer":
        setResult(event.result ?? null);
        setStatus("done");
        break;

      case "error":
        setStatus("error");
        setErrorMessage(event.message ?? "Agent error");
        break;
    }
  }

  async function handleApproveRollback(rollbackTarget: string) {
    const [service, target_version] = rollbackTarget.split("@");
    const response = await fetch("/api/rollback", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Role": role,
      },
      body: JSON.stringify({ service, target_version, incident_id: "INCIDENT-2024-089" }),
    });
    if (!response.ok) {
      const body = await response.json().catch(() => ({}));
      throw new Error((body as { error?: string }).error ?? "Rollback request failed");
    }
  }

  return (
    <div className="min-h-screen bg-slate-50">
      {/* Header */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-10">
        <div className="max-w-4xl mx-auto px-4 py-3 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 bg-red-500 rounded-lg flex items-center justify-center text-white text-sm font-bold">
              AI
            </div>
            <div>
              <h1 className="text-base font-bold text-slate-900 leading-none">
                Incident Triage Agent
              </h1>
              <p className="text-xs text-slate-400 mt-0.5">Powered by Claude + MCP</p>
            </div>
          </div>
          <RoleSelector role={role} onChange={setRole} disabled={isRunning} />
        </div>
      </header>

      <main className="max-w-4xl mx-auto px-4 py-8 space-y-8">
        {/* Incident form */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6">
          <label className="block text-sm font-semibold text-slate-700 mb-2">
            Describe the incident
          </label>
          <textarea
            value={incident}
            onChange={(e) => setIncident(e.target.value)}
            disabled={isRunning}
            rows={4}
            placeholder="e.g. payment-service is experiencing high error rates and slow response times…"
            className="w-full rounded-xl border border-slate-300 px-4 py-3 text-sm text-slate-800
              placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-400
              focus:border-transparent resize-none disabled:bg-slate-50 disabled:cursor-not-allowed
              transition-colors"
          />

          {/* Sample incidents */}
          <div className="mt-3 flex flex-wrap gap-2">
            <span className="text-xs text-slate-400 self-center">Try:</span>
            {SAMPLE_INCIDENTS.map((s, i) => (
              <button
                key={i}
                onClick={() => setIncident(s)}
                disabled={isRunning}
                className="text-xs text-blue-600 hover:text-blue-800 hover:underline disabled:opacity-40
                  disabled:cursor-not-allowed transition-colors"
              >
                Sample {i + 1}
              </button>
            ))}
          </div>

          <div className="mt-4 flex items-center justify-between">
            <div className="text-xs text-slate-400">
              {status === "running" && (
                <span className="text-blue-500 font-medium flex items-center gap-1.5">
                  <span className="w-1.5 h-1.5 bg-blue-500 rounded-full animate-pulse inline-block" />
                  Agent investigating…
                </span>
              )}
              {status === "done" && (
                <span className="text-emerald-600 font-medium">✓ Investigation complete</span>
              )}
              {status === "error" && (
                <span className="text-red-600 font-medium">✗ {errorMessage}</span>
              )}
            </div>
            <div className="flex gap-2">
              {status !== "idle" && (
                <button
                  onClick={resetState}
                  disabled={isRunning}
                  className="px-4 py-2 text-sm rounded-xl border border-slate-300 text-slate-600
                    hover:bg-slate-50 disabled:opacity-40 transition-colors"
                >
                  Reset
                </button>
              )}
              <button
                onClick={handleInvestigate}
                disabled={isRunning || !incident.trim()}
                className="px-5 py-2 bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold
                  rounded-xl transition-colors disabled:opacity-50 disabled:cursor-not-allowed
                  flex items-center gap-2"
              >
                {isRunning ? (
                  <>
                    <svg className="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24">
                      <circle
                        className="opacity-25"
                        cx="12" cy="12" r="10"
                        stroke="currentColor" strokeWidth="4"
                      />
                      <path
                        className="opacity-75"
                        fill="currentColor"
                        d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"
                      />
                    </svg>
                    Investigating…
                  </>
                ) : (
                  "Investigate"
                )}
              </button>
            </div>
          </div>
        </div>

        {/* Tool call timeline */}
        {(isRunning || timelineItems.length > 0) && (
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6">
            <ToolCallTimeline
              items={timelineItems}
              thinkingMessage={thinkingMessage}
            />
          </div>
        )}

        {/* Triage result */}
        {result && (
          <TriageResultCard
            result={result}
            role={role}
            onApproveRollback={handleApproveRollback}
          />
        )}

        {/* MCP server info footer */}
        <div className="text-center text-xs text-slate-400 pb-4">
          <span className="inline-flex items-center gap-4">
            <span>
              MCP Servers:{" "}
              <code className="font-mono bg-slate-100 px-1 py-0.5 rounded">metrics-mcp-server</code>
              {" "}·{" "}
              <code className="font-mono bg-slate-100 px-1 py-0.5 rounded">engineering-mcp-server</code>
            </span>
            <span className="text-slate-300">|</span>
            <span>Audit log: <code className="font-mono bg-slate-100 px-1 py-0.5 rounded">audit-log.json</code></span>
          </span>
        </div>
      </main>
    </div>
  );
}
