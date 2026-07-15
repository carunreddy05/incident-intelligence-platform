import { AuditEntry } from "@/types";
import { writeFileSync, readFileSync, existsSync } from "fs";
import path from "path";

const AUDIT_LOG_PATH = path.join(process.cwd(), "audit-log.json");

export function appendAuditEntry(entry: AuditEntry): void {
  const entries = readAuditLog();
  entries.push(entry);
  try {
    writeFileSync(AUDIT_LOG_PATH, JSON.stringify(entries, null, 2));
  } catch (err) {
    console.error("[audit] Failed to write audit log:", err);
  }
}

export function readAuditLog(): AuditEntry[] {
  if (!existsSync(AUDIT_LOG_PATH)) return [];
  try {
    return JSON.parse(readFileSync(AUDIT_LOG_PATH, "utf-8")) as AuditEntry[];
  } catch {
    return [];
  }
}
