import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import path from "path";
import { MCPServer } from "@/types";

const SERVER_SCRIPTS: Record<MCPServer, string> = {
  metrics: path.join(process.cwd(), "mcp-servers", "metrics", "index.ts"),
  engineering: path.join(process.cwd(), "mcp-servers", "engineering", "index.ts"),
};

export interface MCPToolDef {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
}

export class MCPClient {
  readonly serverName: MCPServer;
  private client: Client;
  private transport: StdioClientTransport;

  constructor(serverName: MCPServer) {
    this.serverName = serverName;

    const tsxBin = path.join(process.cwd(), "node_modules", ".bin", "tsx");
    this.transport = new StdioClientTransport({
      command: tsxBin,
      args: [SERVER_SCRIPTS[serverName]],
      env: { ...process.env, NODE_NO_WARNINGS: "1" },
    });

    this.client = new Client({ name: "incident-agent", version: "1.0.0" });
  }

  async connect(): Promise<void> {
    await this.client.connect(this.transport);
  }

  async listTools(): Promise<MCPToolDef[]> {
    const result = await this.client.listTools();
    return result.tools.map((t) => ({
      name: t.name,
      description: t.description ?? "",
      inputSchema: t.inputSchema as Record<string, unknown>,
    }));
  }

  async callTool(name: string, args: Record<string, unknown>): Promise<string> {
    const result = await this.client.callTool({ name, arguments: args });
    const content = result.content as Array<{ type: string; text?: string }>;
    return content
      .filter((c) => c.type === "text" && c.text)
      .map((c) => c.text!)
      .join("\n");
  }

  async close(): Promise<void> {
    try {
      await this.transport.close();
    } catch {
      // ignore cleanup errors
    }
  }
}
