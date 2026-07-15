import OpenAI from "openai";
import { MCPClient } from "./mcp-client";
import { AgentEvent, TriageResult } from "@/types";

const openai = new OpenAI({
  apiKey: process.env.GROQ_API_KEY,
  baseURL: "https://api.groq.com/openai/v1",
});

const SYSTEM_PROMPT = `You are an expert Site Reliability Engineer (SRE) AI agent specializing in rapid incident triage.

When given an incident description, investigate systematically:
1. Check comprehensive service metrics for the affected service (error rate + latency)
2. Review recent deployments for the affected service
3. Look up PR details for any deployment in the last 2 hours
4. Retrieve the active incident ticket for full context
5. Correlate all data to identify the root cause

Be methodical — gather all relevant data before concluding. Cross-reference deployment timing against when metrics degraded.

After your investigation, output a JSON block with your analysis:
\`\`\`json
{
  "likely_cause": "One concise sentence identifying the root cause",
  "evidence": [
    "Specific evidence point citing actual data (timestamps, percentages, version numbers)",
    "Second evidence point",
    "Third evidence point"
  ],
  "confidence": 85,
  "next_action": "Specific, actionable next step",
  "can_rollback": true,
  "rollback_target": "service-name@previous-version"
}
\`\`\`

Rules:
- confidence is 0–100 based on evidence quality and correlation strength
- can_rollback is true only if a deployment in the last 2 hours is the suspected cause
- rollback_target must be "service@previous_version" format or omit if not applicable
- Always cite actual numbers from tool outputs — never estimate`;

function extractTriageResult(text: string): TriageResult | null {
  const match = text.match(/```json\s*([\s\S]*?)\s*```/);
  if (!match) return null;
  try {
    const raw = JSON.parse(match[1]) as Record<string, unknown>;
    return {
      likely_cause: String(raw.likely_cause ?? ""),
      evidence: Array.isArray(raw.evidence) ? (raw.evidence as string[]) : [],
      confidence: Number(raw.confidence ?? 50),
      next_action: String(raw.next_action ?? ""),
      can_rollback: Boolean(raw.can_rollback),
      rollback_target:
        typeof raw.rollback_target === "string" ? raw.rollback_target : undefined,
    };
  } catch {
    return null;
  }
}

export async function* runIncidentAgent(
  incidentDescription: string
): AsyncGenerator<AgentEvent> {
  const metricsClient = new MCPClient("metrics");
  const engineeringClient = new MCPClient("engineering");

  yield {
    type: "thinking",
    message: "Connecting to MCP servers (metrics + engineering)…",
    timestamp: new Date().toISOString(),
  };

  await metricsClient.connect();
  await engineeringClient.connect();

  // Build tool→client routing map
  const serverToolMap = new Map<string, MCPClient>();
  const metricsTools = await metricsClient.listTools();
  const engineeringTools = await engineeringClient.listTools();

  for (const t of metricsTools) serverToolMap.set(t.name, metricsClient);
  for (const t of engineeringTools) serverToolMap.set(t.name, engineeringClient);

  // Translate MCP tool schema → OpenAI function format
  const openaiTools: OpenAI.ChatCompletionTool[] = [
    ...metricsTools.map((t) => ({
      type: "function" as const,
      function: {
        name: t.name,
        description: t.description,
        parameters: t.inputSchema,
      },
    })),
    ...engineeringTools.map((t) => ({
      type: "function" as const,
      function: {
        name: t.name,
        description: t.description,
        parameters: t.inputSchema,
      },
    })),
  ];

  // OpenAI uses system message inside the messages array
  const messages: OpenAI.ChatCompletionMessageParam[] = [
    { role: "system", content: SYSTEM_PROMPT },
    { role: "user", content: `Investigate this incident: ${incidentDescription}` },
  ];

  try {
    // Agentic loop — runs until the model stops calling tools
    while (true) {
      const response = await openai.chat.completions.create({
        model: "llama-3.3-70b-versatile",
        messages,
        tools: openaiTools,
        tool_choice: "auto",
      });

      const choice = response.choices[0];
      const assistantMessage = choice.message;

      if (choice.finish_reason === "tool_calls" && assistantMessage.tool_calls) {
        // Add the assistant turn (with its tool_calls) to history first
        messages.push(assistantMessage);

        for (const toolCall of assistantMessage.tool_calls) {
          const name = toolCall.function.name;
          const client = serverToolMap.get(name);

          let args: Record<string, unknown>;
          try {
            args = JSON.parse(toolCall.function.arguments) as Record<string, unknown>;
          } catch {
            args = {};
          }

          const callStart = Date.now();

          yield {
            type: "tool_call_start",
            tool: name,
            server: client?.serverName,
            input: args,
            timestamp: new Date().toISOString(),
          };

          let output: string;
          try {
            output = await client!.callTool(name, args);
          } catch (err) {
            output = JSON.stringify({
              error: err instanceof Error ? err.message : "MCP call failed",
            });
          }

          const duration_ms = Date.now() - callStart;

          yield {
            type: "tool_call_end",
            tool: name,
            server: client?.serverName,
            output,
            duration_ms,
            timestamp: new Date().toISOString(),
          };

          // Feed tool result back — OpenAI uses role:"tool" with tool_call_id
          messages.push({
            role: "tool",
            tool_call_id: toolCall.id,
            content: output,
          });
        }
      } else {
        // finish_reason === "stop" — model has finished
        const text = assistantMessage.content ?? "";
        const result = extractTriageResult(text);

        yield {
          type: "final_answer",
          result: result ?? {
            likely_cause: text || "Unable to determine root cause",
            evidence: [],
            confidence: 0,
            next_action: "Manual investigation required",
            can_rollback: false,
          },
          message: text,
          timestamp: new Date().toISOString(),
        };
        break;
      }
    }
  } finally {
    await metricsClient.close();
    await engineeringClient.close();
  }
}
