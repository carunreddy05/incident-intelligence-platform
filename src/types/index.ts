export type Role = "viewer" | "developer" | "admin";

export type MCPServer = "metrics" | "engineering";

export interface ToolCall {
  id: string;
  tool: string;
  server: MCPServer;
  input: Record<string, unknown>;
  output: unknown;
  duration_ms: number;
  timestamp: string;
}

export interface TriageResult {
  likely_cause: string;
  evidence: string[];
  confidence: number;
  next_action: string;
  can_rollback: boolean;
  rollback_target?: string;
}

export type AgentEventType =
  | "thinking"
  | "tool_call_start"
  | "tool_call_end"
  | "final_answer"
  | "error";

export interface AgentEvent {
  type: AgentEventType;
  tool?: string;
  server?: MCPServer;
  input?: Record<string, unknown>;
  output?: unknown;
  duration_ms?: number;
  result?: TriageResult;
  message?: string;
  timestamp: string;
}

export interface AuditEntry {
  id: string;
  timestamp: string;
  role: Role;
  incident_description: string;
  tool_calls: ToolCall[];
  result?: TriageResult;
  action_taken?: string;
}

export interface TimelineItem {
  id: string;
  tool: string;
  server: MCPServer;
  input: Record<string, unknown>;
  output?: unknown;
  status: "running" | "done" | "error";
  duration_ms?: number;
  timestamp: string;
}
