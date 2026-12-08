import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';
import {
  getConfig,
  getLeaderboard,
  getStats,
  listParticipants,
  updateConfig,
  updateParticipantById,
} from '../shared/db.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const EXPORT_PATH = path.resolve(__dirname, '../data/participants-export.csv');

export function createSwalathMcpServer() {
  const server = new McpServer({
    name: 'swalath-competition-mcp',
    version: '1.0.0',
  });

  server.tool(
    'get_competition_stats',
    'Get overall Swalath competition statistics including total count, participant count, unique places, last 24h count, and goal progress.',
    {},
    async () => {
      const stats = getStats();
      const config = getConfig();
      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify({ ...stats, rulesCount: config.rules.length }, null, 2),
          },
        ],
      };
    }
  );

  server.tool(
    'get_leaderboard',
    'Get the top individual reciters and top places (Naad) ranked by total Swalath count.',
    {
      limit: z.number().int().min(1).max(100).optional().describe('Max entries to return (default 20)'),
    },
    async ({ limit }) => {
      const data = getLeaderboard(limit ?? 20);
      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify(data, null, 2),
          },
        ],
      };
    }
  );

  server.tool(
    'list_participants',
    'Search or list Swalath competition participants, optionally filtered by name or place.',
    {
      search: z.string().optional().describe('Search substring for participant name or place'),
      place: z.string().optional().describe('Exact place (Naad) filter'),
      limit: z.number().int().min(1).max(500).optional().describe('Max participants to return (default 50)'),
    },
    async ({ search, place, limit }) => {
      const participants = listParticipants({ search, place, limit: limit ?? 50 });
      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify({ count: participants.length, participants }, null, 2),
          },
        ],
      };
    }
  );

  server.tool(
    'update_competition_config',
    'Update competition settings: title, target goal, cooldown seconds, or rules.',
    {
      competitionTitle: z.string().optional().describe('Competition title'),
      targetGoal: z.number().int().min(1).optional().describe('Target total Swalath goal'),
      cooldownSeconds: z.number().int().min(1).optional().describe('Cooldown seconds between taps'),
      rules: z
        .array(
          z.object({
            en: z.string().describe('Rule in English'),
            ml: z.string().describe('Rule in Malayalam'),
          })
        )
        .optional()
        .describe('Full list of competition rules'),
    },
    async ({ competitionTitle, targetGoal, cooldownSeconds, rules }) => {
      const updated = updateConfig({ competitionTitle, targetGoal, cooldownSeconds, rules });
      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify(updated, null, 2),
          },
        ],
      };
    }
  );

  server.tool(
    'manage_participant',
    'Update a participant details/count or remove an invalid/duplicate participant by ID.',
    {
      id: z.string().describe('Participant UUID'),
      name: z.string().optional().describe('Updated name'),
      place: z.string().optional().describe('Updated place'),
      count: z.number().int().min(0).optional().describe('Updated Swalath count'),
      remove: z.boolean().optional().describe('Set true to permanently delete this participant'),
    },
    async ({ id, name, place, count, remove }) => {
      const result = updateParticipantById(id, { name, place, count, remove });
      if (!result) {
        return {
          isError: true,
          content: [{ type: 'text', text: `Participant with id ${id} not found.` }],
        };
      }
      return {
        content: [{ type: 'text', text: JSON.stringify(result, null, 2) }],
      };
    }
  );

  server.tool(
    'export_participants_csv',
    'Export all participants and their Swalath counts to a CSV file in data/participants-export.csv.',
    {},
    async () => {
      const rows = listParticipants({ limit: 500 });
      const escapeCsv = (val) => {
        const s = String(val ?? '');
        return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
      };
      const header = 'id,username,name,place,count,created_at,updated_at';
      const lines = rows.map((r) =>
        [
          r.id,
          r.username || '',
          r.name,
          r.place,
          r.count,
          new Date(r.created_at).toISOString(),
          new Date(r.updated_at).toISOString(),
        ]
          .map(escapeCsv)
          .join(',')
      );
      const csv = [header, ...lines].join('\n');
      fs.mkdirSync(path.dirname(EXPORT_PATH), { recursive: true });
      fs.writeFileSync(EXPORT_PATH, csv, 'utf8');
      return {
        content: [
          {
            type: 'text',
            text: `Exported ${rows.length} participants to ${EXPORT_PATH}\n\n${csv}`,
          },
        ],
      };
    }
  );

  return server;
}
