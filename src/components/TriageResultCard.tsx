"use client";

import { useState } from "react";
import { Role, TriageResult } from "@/types";

function ConfidenceBar({ value }: { value: number }) {
  const color =
    value >= 80 ? "bg-emerald-500" : value >= 60 ? "bg-yellow-500" : "bg-red-500";
  const label =
    value >= 80 ? "High" : value >= 60 ? "Medium" : "Low";

  return (
    <div className="flex items-center gap-3">
      <div className="flex-1 bg-slate-200 rounded-full h-2">
        <div
          className={`h-2 rounded-full transition-all duration-700 ${color}`}
          style={{ width: `${value}%` }}
        />
      </div>
      <span className={`text-sm font-bold tabular-nums ${
        value >= 80 ? "text-emerald-600" : value >= 60 ? "text-yellow-600" : "text-red-600"
      }`}>
        {value}% <span className="font-normal text-slate-400">({label})</span>
      </span>
    </div>
  );
}

interface TriageResultCardProps {
  result: TriageResult;
  role: Role;
  onApproveRollback: (target: string) => Promise<void>;
}

export function TriageResultCard({ result, role, onApproveRollback }: TriageResultCardProps) {
  const [rollbackState, setRollbackState] = useState<
    "idle" | "confirming" | "loading" | "done" | "error"
  >("idle");
  const [rollbackMessage, setRollbackMessage] = useState("");

  const [service, version] = result.rollback_target?.split("@") ?? [];

  const handleRollback = async () => {
    if (rollbackState === "confirming") {
      setRollbackState("loading");
      try {
        await onApproveRollback(result.rollback_target!);
        setRollbackState("done");
        setRollbackMessage(`Rollback of ${result.rollback_target} approved and queued.`);
      } catch (err) {
        setRollbackState("error");
        setRollbackMessage(err instanceof Error ? err.message : "Rollback failed");
      }
    } else {
      setRollbackState("confirming");
    }
  };

  return (
    <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
      {/* Header */}
      <div className="bg-gradient-to-r from-slate-800 to-slate-700 px-6 py-4">
        <div className="flex items-center gap-2">
          <span className="text-lg">🔎</span>
          <h2 className="text-white font-semibold">Investigation Result</h2>
        </div>
      </div>

      <div className="p-6 space-y-5">
        {/* Confidence */}
        <div>
          <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-2">
            Confidence
          </p>
          <ConfidenceBar value={result.confidence} />
        </div>

        {/* Likely Cause */}
        <div>
          <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-2">
            Likely Cause
          </p>
          <div className="bg-red-50 border border-red-200 rounded-xl px-4 py-3">
            <p className="text-slate-800 font-medium leading-snug">{result.likely_cause}</p>
          </div>
        </div>

        {/* Evidence */}
        {result.evidence.length > 0 && (
          <div>
            <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-2">
              Evidence
            </p>
            <ul className="space-y-2">
              {result.evidence.map((e, i) => (
                <li key={i} className="flex items-start gap-2 text-sm text-slate-700">
                  <span className="text-blue-400 mt-0.5 shrink-0">▸</span>
                  <span>{e}</span>
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* Next Action */}
        <div>
          <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-2">
            Recommended Next Action
          </p>
          <div className="bg-blue-50 border border-blue-200 rounded-xl px-4 py-3">
            <p className="text-slate-800 text-sm leading-snug">{result.next_action}</p>
          </div>
        </div>

        {/* Rollback section */}
        {result.can_rollback && result.rollback_target && (
          <div className="pt-2 border-t border-slate-100">
            <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-3">
              Rollback Option
            </p>

            {role === "viewer" ? (
              <div className="flex items-center gap-2 text-sm text-slate-400 bg-slate-50 rounded-xl px-4 py-3">
                <span>🔒</span>
                <span>
                  Rollback to{" "}
                  <code className="font-mono">{result.rollback_target}</code> —
                  requires Developer or Admin role
                </span>
              </div>
            ) : role === "developer" ? (
              <div className="bg-yellow-50 border border-yellow-200 rounded-xl px-4 py-3">
                <div className="flex items-start gap-2 text-sm text-yellow-800">
                  <span className="text-base">💡</span>
                  <div>
                    <p className="font-medium">Rollback Recommended</p>
                    <p className="mt-0.5 text-yellow-700">
                      Roll back <code className="font-mono font-semibold">{service}</code> to{" "}
                      <code className="font-mono font-semibold">{version}</code> — contact an Admin to approve.
                    </p>
                  </div>
                </div>
              </div>
            ) : (
              /* admin */
              <div>
                {rollbackState === "done" ? (
                  <div className="bg-emerald-50 border border-emerald-200 rounded-xl px-4 py-3 text-sm text-emerald-700 font-medium">
                    ✅ {rollbackMessage}
                  </div>
                ) : rollbackState === "error" ? (
                  <div className="bg-red-50 border border-red-200 rounded-xl px-4 py-3 text-sm text-red-700">
                    ❌ {rollbackMessage}
                  </div>
                ) : (
                  <div className="space-y-2">
                    {rollbackState === "confirming" && (
                      <p className="text-sm text-red-600 bg-red-50 border border-red-200 rounded-xl px-4 py-2">
                        ⚠️ This will roll back{" "}
                        <strong>{service}</strong> to version{" "}
                        <strong>{version}</strong>. Click again to confirm.
                      </p>
                    )}
                    <button
                      onClick={handleRollback}
                      disabled={rollbackState === "loading"}
                      className={`w-full py-2.5 px-4 rounded-xl text-sm font-semibold transition-all
                        ${rollbackState === "confirming"
                          ? "bg-red-600 hover:bg-red-700 text-white"
                          : "bg-orange-500 hover:bg-orange-600 text-white"
                        }
                        disabled:opacity-60 disabled:cursor-not-allowed`}
                    >
                      {rollbackState === "loading"
                        ? "Approving…"
                        : rollbackState === "confirming"
                        ? `⚠️ Confirm Rollback → ${version}`
                        : `🔄 Approve Rollback: ${service} → ${version}`}
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
