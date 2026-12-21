import {
  callMcpTool,
  MCP_PROTOCOL_VERSION,
  MCP_RESOURCES,
  MCP_SERVER_INFO,
  MCP_TOOLS,
  readMcpResource,
} from '../services/mcpService.js';

export function getMcpManifest(_req, res) {
  res.json({
    protocolVersion: MCP_PROTOCOL_VERSION,
    serverInfo: MCP_SERVER_INFO,
    capabilities: {
      tools: { listChanged: false },
      resources: { listChanged: false },
    },
    tools: MCP_TOOLS,
    resources: MCP_RESOURCES,
  });
}

export async function handleMcpRpc(req, res, next) {
  try {
    const { jsonrpc, id = null, method, params = {} } = req.body || {};
    if (jsonrpc !== '2.0' || typeof method !== 'string') {
      return res.status(400).json({
        jsonrpc: '2.0',
        id,
        error: { code: -32600, message: 'Invalid JSON-RPC 2.0 MCP request.' },
      });
    }

    switch (method) {
      case 'initialize':
        return res.json({
          jsonrpc: '2.0',
          id,
          result: {
            protocolVersion: MCP_PROTOCOL_VERSION,
            serverInfo: MCP_SERVER_INFO,
            capabilities: { tools: {}, resources: {} },
          },
        });
      case 'tools/list':
        return res.json({ jsonrpc: '2.0', id, result: { tools: MCP_TOOLS } });
      case 'tools/call': {
        const result = await callMcpTool(params.name, params.arguments);
        if (!result) {
          return res.status(404).json({
            jsonrpc: '2.0',
            id,
            error: { code: -32601, message: `Unknown MCP tool: ${params.name}` },
          });
        }
        return res.json({
          jsonrpc: '2.0',
          id,
          result: {
            isError: result.isError,
            content: [{ type: 'text', text: JSON.stringify(result.data) }],
          },
        });
      }
      case 'resources/list':
        return res.json({ jsonrpc: '2.0', id, result: { resources: MCP_RESOURCES } });
      case 'resources/read': {
        const resource = await readMcpResource(params.uri);
        if (!resource) {
          return res.status(404).json({
            jsonrpc: '2.0',
            id,
            error: { code: -32002, message: `Unknown MCP resource: ${params.uri}` },
          });
        }
        return res.json({
          jsonrpc: '2.0',
          id,
          result: {
            contents: [
              {
                uri: params.uri,
                mimeType: resource.mimeType,
                text: JSON.stringify(resource.data),
              },
            ],
          },
        });
      }
      default:
        return res.status(404).json({
          jsonrpc: '2.0',
          id,
          error: { code: -32601, message: `Method not found: ${method}` },
        });
    }
  } catch (err) {
    next(err);
  }
}
