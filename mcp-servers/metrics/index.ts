import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";

// Mock metrics data — realistic incident scenario: payment-service degraded after deploy
const MOCK_METRICS: Record<string, {
  latency: { p50: number; p95: number; p99: number; unit: string };
  error_rate: { rate: number; total_requests: number; error_count: number; window: string };
  status: string;
}> = {
  "payment-service": {
    latency: { p50: 850, p95: 2300, p99: 4200, unit: "ms" },
    error_rate: { rate: 15.3, total_requests: 12450, error_count: 1904, window: "5m" },
    status: "degraded",
  },
  "auth-service": {
    latency: { p50: 45, p95: 120, p99: 180, unit: "ms" },
    error_rate: { rate: 0.1, total_requests: 34200, error_count: 34, window: "5m" },
    status: "healthy",
  },
  "api-gateway": {
    latency: { p50: 95, p95: 380, p99: 720, unit: "ms" },
    error_rate: { rate: 2.1, total_requests: 45600, error_count: 957, window: "5m" },
    status: "degraded",
  },
  "notification-service": {
    latency: { p50: 210, p95: 450, p99: 680, unit: "ms" },
    error_rate: { rate: 0.3, total_requests: 8900, error_count: 26, window: "5m" },
    status: "healthy",
  },
  "order-service": {
    latency: { p50: 130, p95: 290, p99: 420, unit: "ms" },
    error_rate: { rate: 0.8, total_requests: 22300, error_count: 178, window: "5m" },
    status: "healthy",
  },
};

const DEFAULT_METRIC = {
  latency: { p50: 50, p95: 150, p99: 200, unit: "ms" },
  error_rate: { rate: 0.1, total_requests: 10000, error_count: 10, window: "5m" },
  status: "healthy",
};

const server = new McpServer({
  name: "metrics-mcp-server",
  version: "1.0.0",
});

server.tool(
  "get_latency",
  "Get P50/P95/P99 latency metrics for a service over a time window",
  {
    service: z.string().describe("Name of the service (e.g. payment-service, auth-service)"),
    window_minutes: z
      .number()
      .optional()
      .default(5)
      .describe("Time window in minutes (default: 5)"),
  },
  async ({ service, window_minutes = 5 }) => {
    const data = MOCK_METRICS[service] ?? DEFAULT_METRIC;
    const result = {
      service,
      window_minutes,
      ...data.latency,
      baseline: { p50: 48, p95: 130, p99: 200 },
      timestamp: new Date().toISOString(),
    };
    return {
      content: [{ type: "text" as const, text: JSON.stringify(result, null, 2) }],
    };
  }
);

server.tool(
  "get_error_rate",
  "Get the current error rate percentage for a service",
  {
    service: z.string().describe("Name of the service to query"),
    window_minutes: z
      .number()
      .optional()
      .default(5)
      .describe("Time window in minutes (default: 5)"),
  },
  async ({ service, window_minutes = 5 }) => {
    const data = MOCK_METRICS[service] ?? DEFAULT_METRIC;
    const result = {
      service,
      window_minutes,
      ...data.error_rate,
      baseline_rate: 0.3,
      alert_threshold: 5.0,
      timestamp: new Date().toISOString(),
    };
    return {
      content: [{ type: "text" as const, text: JSON.stringify(result, null, 2) }],
    };
  }
);

server.tool(
  "get_service_metrics",
  "Get a full metrics snapshot for a service: latency, error rate, health status, and recent trend",
  {
    service: z.string().describe("Name of the service to query"),
  },
  async ({ service }) => {
    const data = MOCK_METRICS[service] ?? DEFAULT_METRIC;
    const result = {
      service,
      status: data.status,
      latency: {
        ...data.latency,
        baseline: { p50: 48, p95: 130, p99: 200 },
      },
      error_rate: {
        ...data.error_rate,
        baseline_rate: 0.3,
      },
      trend: data.status === "degraded"
        ? "SPIKE — metrics elevated since ~45 minutes ago"
        : "STABLE",
      timestamp: new Date().toISOString(),
    };
    return {
      content: [{ type: "text" as const, text: JSON.stringify(result, null, 2) }],
    };
  }
);

async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
}

main().catch(process.stderr.write.bind(process.stderr));
