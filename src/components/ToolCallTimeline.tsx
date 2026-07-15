"use client";

import { useState } from "react";
import { TimelineItem, MCPServer } from "@/types";

const SERVER_BADGE: Record<MCPServer, { label: string; color: string }> = {
  metrics: { label: "metrics", color: "bg-emerald-100 text-emerald-700" },
  engineering: { label: "engineering", color: "bg-blue-100 text-blue-700" },
};

const TOOL_ICONS: Record<string, string> = {
  get_latency: "📊",
  get_error_rate: "🚨",
  get_service_metrics: "🔬",
  get_recent_deployments: "🚀",
  get_recent_prs: "🔀",
  get_incident_ticket: "🎫",
};

function CollapsibleOutput({ output }: { output: unknown }) {
  const [open, setOpen] = useState(false);
  const text = typeof output === "string" ? output : JSON.stringify(output, null, 2);

  return (
    <div className="mt-2">
      <button
        onClick={() => setOpen((v) => !v)}
        className="flex items-center gap-1 text-xs text-slate-400 hover:text-slate-600 transition-colors"
      >
        <svg
          className={`w-3 h-3 transition-transform ${open ? "rotate-90" : ""}`}
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
        >
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
        </svg>
        {open ? "Hide" : "Show"} raw output
      </button>
      {open && (
        <pre className="mt-2 p-3 bg-slate-900 text-slate-100 text-xs rounded-lg overflow-x-auto max-h-64 font-mono leading-relaxed">
          {text}
        </pre>
      )}
    </div>
  );
}

interface ToolCallTimelineProps {
  items: TimelineItem[];
  thinkingMessage?: string;
}

export function ToolCallTimeline({ items, thinkingMessage }: ToolCallTimelineProps) {
  if (!thinkingMessage && items.length === 0) return null;

  return (
    <div className="space-y-1">
      <h2 className="text-sm font-semibold text-slate-500 uppercase tracking-wider mb-3">
        Tool Call Timeline
      </h2>

      {thinkingMessage && items.length === 0 && (
        <div className="flex items-center gap-2 text-sm text-slate-500 py-2">
          <span className="flex gap-0.5">
            <span className="animate-pulse-dot w-1.5 h-1.5 bg-blue-400 rounded-full" style={{ animationDelay: "0ms" }} />
            <span className="animate-pulse-dot w-1.5 h-1.5 bg-blue-400 rounded-full" style={{ animationDelay: "200ms" }} />
            <span className="animate-pulse-dot w-1.5 h-1.5 bg-blue-400 rounded-full" style={{ animationDelay: "400ms" }} />
          </span>
          {thinkingMessage}
        </div>
      )}

      <div className="relative">
        {items.length > 0 && (
          <div className="absolute left-4 top-0 bottom-0 w-px bg-slate-200" />
        )}

        <div className="space-y-3">
          {items.map((item) => {
            const badge = SERVER_BADGE[item.server];
            const icon = TOOL_ICONS[item.tool] ?? "🔧";

            return (
              <div key={item.id} className="relative pl-10">
                {/* Timeline dot */}
                <div
                  className={`absolute left-2.5 top-3 w-3 h-3 rounded-full border-2 border-white
                    ${item.status === "running"
                      ? "bg-blue-400 animate-pulse"
                      : item.status === "error"
                      ? "bg-red-400"
                      : "bg-emerald-400"
                    }`}
                />

                <div className="bg-white rounded-xl border border-slate-200 p-3 shadow-sm">
                  <div className="flex items-start justify-between gap-2 flex-wrap">
                    <div className="flex items-center gap-2">
                      <span className="text-base">{icon}</span>
                      <code className="text-sm font-semibold text-slate-800">
                        {item.tool}
                      </code>
                      <span
                        className={`text-xs px-2 py-0.5 rounded-full font-medium ${badge.color}`}
                      >
                        {badge.label}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      {item.status === "running" ? (
                        <span className="text-xs text-blue-500 font-medium animate-pulse">
                          running…
                        </span>
                      ) : item.status === "done" ? (
                        <span className="text-xs text-slate-400">
                          {item.duration_ms}ms
                        </span>
                      ) : (
                        <span className="text-xs text-red-500">error</span>
                      )}
                    </div>
                  </div>

                  {/* Input params */}
                  <div className="mt-2 flex flex-wrap gap-2">
                    {Object.entries(item.input).map(([k, v]) => (
                      <span
                        key={k}
                        className="text-xs bg-slate-50 border border-slate-200 rounded px-2 py-0.5 font-mono"
                      >
                        <span className="text-slate-400">{k}=</span>
                        <span className="text-slate-700">{String(v)}</span>
                      </span>
                    ))}
                  </div>

                  {/* Raw output collapsible */}
                  {item.output !== undefined && (
                    <CollapsibleOutput output={item.output} />
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
