import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";

// Mock engineering data — correlated with the metrics incident scenario
const MOCK_DEPLOYMENTS = [
  {
    id: "deploy-20240615-847",
    service: "payment-service",
    version: "v2.3.1",
    previous_version: "v2.3.0",
    deployed_at: new Date(Date.now() - 45 * 60 * 1000).toISOString(),
    deployed_by: "github-actions[bot]",
    status: "completed",
    commit_sha: "a1b2c3d4e5",
    pr_number: 847,
    change_summary: "Update payment processor SDK from v3.8.1 to v4.2.0",
    rollback_available: true,
  },
  {
    id: "deploy-20240615-843",
    service: "api-gateway",
    version: "v1.9.2",
    previous_version: "v1.9.1",
    deployed_at: new Date(Date.now() - 3 * 60 * 60 * 1000).toISOString(),
    deployed_by: "github-actions[bot]",
    status: "completed",
    commit_sha: "e5f6g7h8i9",
    pr_number: 843,
    change_summary: "Add X-RateLimit headers to upstream requests",
    rollback_available: true,
  },
  {
    id: "deploy-20240614-838",
    service: "auth-service",
    version: "v3.1.0",
    previous_version: "v3.0.9",
    deployed_at: new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString(),
    deployed_by: "github-actions[bot]",
    status: "completed",
    commit_sha: "j0k1l2m3n4",
    pr_number: 838,
    change_summary: "Upgrade JWT library to v9.0.0 for CVE-2024-21538",
    rollback_available: true,
  },
  {
    id: "deploy-20240614-831",
    service: "order-service",
    version: "v5.0.4",
    previous_version: "v5.0.3",
    deployed_at: new Date(Date.now() - 30 * 60 * 60 * 1000).toISOString(),
    deployed_by: "github-actions[bot]",
    status: "completed",
    commit_sha: "o5p6q7r8s9",
    pr_number: 831,
    change_summary: "Fix race condition in order deduplication logic",
    rollback_available: false,
  },
];

const MOCK_PRS: Record<number, object> = {
  847: {
    number: 847,
    title: "Update payment processor SDK to v4.2.0",
    author: "alex-chen",
    state: "merged",
    merged_at: new Date(Date.now() - 60 * 60 * 1000).toISOString(),
    base: "main",
    head: "feat/upgrade-payment-sdk-v4",
    files_changed: 14,
    additions: 312,
    deletions: 189,
    description: `Upgrades the Stripe payment processor SDK from v3.8.1 to v4.2.0.

## Changes
- SDK initialization now uses a connection pool (configurable via PAYMENT_POOL_SIZE env var, defaults to 5)
- Retry behavior changed: exponential backoff replaces fixed-interval retry
- **BREAKING CHANGE (v4.x):** Default timeout changed from 10s to 30s per request
- New structured error types replace legacy error codes

## Testing
- Unit tests updated for new SDK interface
- Staging tested for 2 hours — no issues observed

## Risk
Medium — significant SDK version bump with timeout behavior change.`,
    labels: ["dependency-upgrade", "payments-team", "medium-risk"],
    reviewers: ["sarah-m", "dev-lead"],
    review_status: "approved",
  },
  843: {
    number: 843,
    title: "Add X-RateLimit headers to upstream requests",
    author: "sam-infra",
    state: "merged",
    merged_at: new Date(Date.now() - 3.5 * 60 * 60 * 1000).toISOString(),
    base: "main",
    head: "fix/rate-limit-headers",
    files_changed: 3,
    additions: 45,
    deletions: 12,
    description: "Adds X-RateLimit-Limit and X-RateLimit-Remaining headers to all upstream requests per API governance policy.",
    labels: ["api-gateway", "low-risk"],
    reviewers: ["ops-team"],
    review_status: "approved",
  },
  838: {
    number: 838,
    title: "Upgrade JWT library to v9.0.0 for CVE-2024-21538",
    author: "security-bot",
    state: "merged",
    merged_at: new Date(Date.now() - 24.5 * 60 * 60 * 1000).toISOString(),
    base: "main",
    head: "security/jwt-cve-2024-21538",
    files_changed: 2,
    additions: 8,
    deletions: 8,
    description: "Security patch: upgrade jsonwebtoken to v9.0.0 to address CVE-2024-21538 (CVSS 9.1). Drop-in replacement — no API changes.",
    labels: ["security", "low-risk"],
    reviewers: ["security-team"],
    review_status: "approved",
  },
};

const MOCK_INCIDENTS: Record<string, object> = {
  "INCIDENT-2024-089": {
    id: "INCIDENT-2024-089",
    title: "payment-service: High error rate and latency spike",
    severity: "SEV-2",
    status: "investigating",
    created_at: new Date(Date.now() - 32 * 60 * 1000).toISOString(),
    affected_services: ["payment-service", "api-gateway"],
    description:
      "Users reporting payment failures across checkout flow. Error rate spiked from baseline <0.3% to 15.3%. P99 latency jumped from ~200ms to >4200ms. Estimated impact: ~15% of checkout attempts failing, ~$12k/min revenue impact.",
    timeline: [
      {
        time: new Date(Date.now() - 34 * 60 * 1000).toISOString(),
        event: "Automated alert: payment-service error_rate > 5% for 3m",
      },
      {
        time: new Date(Date.now() - 32 * 60 * 1000).toISOString(),
        event: "Incident declared by on-call engineer (jordan-k)",
      },
      {
        time: new Date(Date.now() - 30 * 60 * 1000).toISOString(),
        event: "On-call rotation paged via PagerDuty",
      },
      {
        time: new Date(Date.now() - 25 * 60 * 1000).toISOString(),
        event: "Payments team lead online — checking recent changes",
      },
      {
        time: new Date(Date.now() - 15 * 60 * 1000).toISOString(),
        event: "AI Triage Agent investigation started",
      },
    ],
    assigned_to: "jordan-k",
    slack_channel: "#incident-2024-089",
    runbook: "https://docs.example.com/runbooks/payment-service-degraded",
  },
};

const server = new McpServer({
  name: "engineering-mcp-server",
  version: "1.0.0",
});

server.tool(
  "get_recent_deployments",
  "Get the most recent deployments across all services or a specific service, ordered by time descending",
  {
    service: z
      .string()
      .optional()
      .describe("Filter by service name (optional — omit to see all services)"),
    limit: z
      .number()
      .optional()
      .default(10)
      .describe("Maximum deployments to return (default: 10)"),
  },
  async ({ service, limit = 10 }) => {
    let deployments = MOCK_DEPLOYMENTS;
    if (service) {
      deployments = deployments.filter((d) => d.service === service);
    }
    const result = {
      deployments: deployments.slice(0, limit),
      total: deployments.length,
      queried_at: new Date().toISOString(),
    };
    return {
      content: [{ type: "text" as const, text: JSON.stringify(result, null, 2) }],
    };
  }
);

server.tool(
  "get_recent_prs",
  "Get details of a merged pull request by PR number, including file changes, description, and reviewer notes",
  {
    pr_number: z.number().describe("The pull request number to look up"),
  },
  async ({ pr_number }) => {
    const pr = MOCK_PRS[pr_number];
    if (!pr) {
      return {
        content: [
          {
            type: "text" as const,
            text: JSON.stringify({ error: `PR #${pr_number} not found in recent history` }),
          },
        ],
      };
    }
    return {
      content: [{ type: "text" as const, text: JSON.stringify(pr, null, 2) }],
    };
  }
);

server.tool(
  "get_incident_ticket",
  "Get the details of an active incident ticket including timeline, affected services, and severity",
  {
    incident_id: z
      .string()
      .optional()
      .describe(
        "Incident ID (e.g. INCIDENT-2024-089). If omitted, returns the most recent active incident."
      ),
  },
  async ({ incident_id }) => {
    let incident: object | undefined;
    if (incident_id) {
      incident = MOCK_INCIDENTS[incident_id];
    } else {
      incident = Object.values(MOCK_INCIDENTS)[0];
    }
    if (!incident) {
      return {
        content: [
          {
            type: "text" as const,
            text: JSON.stringify({ error: "No active incident found" }),
          },
        ],
      };
    }
    return {
      content: [{ type: "text" as const, text: JSON.stringify(incident, null, 2) }],
    };
  }
);

async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
}

main().catch(process.stderr.write.bind(process.stderr));
