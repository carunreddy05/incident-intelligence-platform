# Incident Intelligence Platform

🚀 **A demo platform for AI-powered incident triage and root cause analysis**

This is a learning project showcasing how to orchestrate AI agents with the Model Context Protocol (MCP). It demonstrates rapid incident investigation by combining real-time metrics, deployment history, and code changes using LLM-based tool calling and reasoning.

Built with Next.js, Groq LLM, MCP servers, and TypeScript.

## Architecture

```
Browser (React UI)
    │
    │ POST /api/investigate (Server-Sent Events stream)
    ▼
Next.js API Route (Node.js)
    │
    ├─── Groq LLM (llama-3.3-70b via OpenAI API)
    │        │ Calls tools in agentic loop
    │        ▼
    │    Agent Orchestrator (src/lib/agent.ts)
    │        │
    │        ├── metrics-mcp-server (subprocess)
    │        │       • get_latency (P50/P95/P99)
    │        │       • get_error_rate
    │        │       • get_service_metrics
    │        │
    │        └── engineering-mcp-server (subprocess)
    │                • get_recent_deployments
    │                • get_recent_prs
    │                • get_incident_ticket
    │
    └── audit-log.json  (all investigations logged)
```

**Data flow:**
1. User submits incident description + selects role (viewer/developer/admin)
2. API route checks RBAC permission, then spawns MCP servers as subprocesses
3. Agent lists all tools from MCP servers, passes them to Groq LLM
4. Groq LLM (llama-3.3-70b) analyzes incident and decides which tools to call
5. Each tool call is routed to the appropriate MCP server over stdio
6. Results stream back to browser in real-time as Server-Sent Events
7. LLM synthesizes data and returns structured JSON analysis
8. Investigation is logged to `audit-log.json` for compliance

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Frontend | Next.js 16 App Router, React 19, TypeScript, Tailwind CSS |
| LLM | Groq (llama-3.3-70b) via OpenAI-compatible API |
| Tool Orchestration | MCP TypeScript SDK (stdio subprocess transport) |
| Backend | Node.js API Routes with Server-Sent Events streaming |
| Observability | Audit logging (append-only JSON), RBAC via headers |
| Language | TypeScript throughout |

## 🚀 Quick Start

### Prerequisites
- Node.js 18+
- A free Groq API key ([get one here](https://console.groq.com/keys))

### Setup

```bash
# 1. Clone the repo
git clone https://github.com/yourusername/incident-intelligence-platform.git
cd incident-intelligence-platform

# 2. Install dependencies
npm install

# 3. Configure Groq API key
cp .env.example .env.local
# Edit .env.local and add your GROQ_API_KEY from https://console.groq.com/keys

# 4. Start the dev server
npm run dev

# 5. Open the platform
open http://localhost:3000
```

### Using the Platform

1. **Describe an incident** — Type a description like "payment-service has high error rates"
2. **Select your role** — Choose viewer, developer, or admin
3. **Click "Investigate"** — Watch the AI gather metrics, check deployments, and correlate data
4. **Review results** — See root cause analysis with evidence and recommended actions

## MCP Servers

Both servers live in `mcp-servers/` and are spawned as child processes per-request using the `tsx` runtime (no compilation step needed).

### metrics-mcp-server
| Tool | Description |
|------|-------------|
| `get_latency` | P50/P95/P99 latency for a service over N minutes |
| `get_error_rate` | Error rate %, total requests, error count |
| `get_service_metrics` | Full snapshot: latency + error rate + trend + health status |

### engineering-mcp-server
| Tool | Description |
|------|-------------|
| `get_recent_deployments` | Recent deploys across all services or filtered by service |
| `get_recent_prs` | PR details (title, description, files changed, author notes) by number |
| `get_incident_ticket` | Active incident ticket with timeline and severity |

## RBAC

Roles are passed via the `X-Role` request header and enforced server-side:

| Role | Investigate | See Rollback Option | Approve Rollback |
|------|:-----------:|:-------------------:|:----------------:|
| viewer | ✅ | ❌ | ❌ |
| developer | ✅ | ✅ (recommend only) | ❌ |
| admin | ✅ | ✅ | ✅ |

## Audit Log

Every investigation is appended to `audit-log.json`:
```json
{
  "id": "uuid",
  "timestamp": "ISO-8601",
  "role": "developer",
  "incident_description": "payment-service error rates...",
  "tool_calls": [
    {
      "tool": "get_service_metrics",
      "server": "metrics",
      "input": { "service": "payment-service" },
      "output": "...",
      "duration_ms": 134
    }
  ],
  "result": {
    "likely_cause": "...",
    "evidence": ["..."],
    "confidence": 87,
    "next_action": "...",
    "can_rollback": true,
    "rollback_target": "payment-service@v2.3.0"
  }
}
```

Rollback approvals also get their own audit entries with `action_taken` set.

---

## Architecture Tradeoffs

### 1. Stdio vs HTTP transport for MCP
**Chosen:** stdio (spawn subprocess per request)  
**Tradeoff:** Stdio is simple to set up and has no port management, but spawning a new process per request adds ~100-200ms overhead and doesn't scale horizontally. In production, use SSE or Streamable HTTP transport so MCP servers run as persistent services behind a load balancer.

### 2. Streaming (SSE) vs polling
**Chosen:** Server-Sent Events (SSE) via ReadableStream  
**Tradeoff:** SSE gives real-time tool-call visibility which is great UX, but it requires persistent connections and doesn't work with serverless functions that have <30s timeouts. For production: use WebSockets or a job queue (Redis + polling) for long-running agents.

### 3. JSON file vs database for audit log
**Chosen:** Append-only JSON file  
**Tradeoff:** Zero dependencies, trivially portable, easy to inspect. Breaks under concurrent writes and doesn't support queries. In production: SQLite (single-node), Postgres (multi-node), or a dedicated audit system (Datadog, Splunk).

### 4. Per-request MCP lifecycle vs singleton
**Chosen:** Spawn and close MCP servers per request  
**Tradeoff:** Clean lifecycle, no leaked processes. Slower due to subprocess startup. A singleton connection pool would be faster but requires careful cleanup on hot reload and serverless cold starts.

### 5. Mock data (for demo purposes)
**Chosen:** All data is mock/hardcoded  
**Why:** This is a learning project — it's fully self-contained and requires no external infrastructure. You can run it locally without any real services.  
**In production:** Wire `get_latency` to Prometheus/Datadog, `get_recent_deployments` to Argo/Spinnaker, `get_recent_prs` to GitHub API, `get_incident_ticket` to incident management system.

---

## Staff Engineer Discussion Points

### On MCP as an abstraction layer
MCP enforces a clean separation: the AI model doesn't know (or care) whether metrics come from Prometheus, Datadog, or a SQLite mock. Tool definitions are the contract. This lets you swap implementations without touching the agent — the same principle as dependency injection. The risk is over-abstracting: if every tool call is a round-trip to a subprocess, latency compounds in long agentic loops.

### On the agentic loop and token efficiency
The agent runs in a loop, calling tools until the LLM returns `finish_reason: "stop"`. In this demo, the Groq LLM typically makes 4-6 tool calls before concluding. At scale:
- Tool call chains compound latency (each MCP round-trip + Claude API round-trip)
- Token usage grows with conversation history — implement sliding context windows or summarization
- Set `max_tokens` and max-iteration guards to prevent runaway agents
- Structured outputs (JSON schemas enforced server-side) reduce parsing failures

### On RBAC and the trust boundary
⚠️ **Demo note:** The current RBAC trusts the `X-Role` header — this is intentional for a learning project. Production systems must:
- Authentication (JWT, session cookie) before role extraction
- Role claims from the token, not a client-supplied header
- Server-side authz checks on every tool call, not just at the API route boundary
- The AI agent itself should not be the authorization gate — keep authz in the middleware

### On observability as a first-class concern
The audit log here is minimal. A production incident triage system needs:
- **Trace IDs** propagated through agent → MCP → downstream calls (OpenTelemetry)
- **Latency histograms** per tool call to spot slow MCP servers
- **Agent accuracy metrics**: compare agent conclusions to post-incident reports
- **Human-in-the-loop tracking**: was the recommendation followed? Did it resolve the incident?

### On safety and blast radius
An AI agent with rollback authority is a serious risk surface:
- Rollbacks should always require human confirmation (two-person rule for SEV-1)
- Dry-run mode: show what the rollback would do before executing
- Blast radius estimation: how many users affected if rollback itself fails?
- Circuit breaker: if the agent calls tools >N times without a conclusion, escalate to human

### On scaling the pattern
This architecture maps well to a hub-and-spoke model:
- One `IncidentAgent` orchestrator
- N domain-specific MCP servers (database, infra, code, comms)
- Each team owns their MCP server — the interface contract (tool name + JSON schema) is stable
- The orchestrator can be swapped (Claude → GPT-4o → local model) without touching MCP servers

This is the key selling point of MCP: it decouples the model from the tools, the same way REST decoupled clients from servers.
