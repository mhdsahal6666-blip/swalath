import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { createSwalathMcpServer } from './createServer.js';

const server = createSwalathMcpServer();
const transport = new StdioServerTransport();
await server.connect(transport);
