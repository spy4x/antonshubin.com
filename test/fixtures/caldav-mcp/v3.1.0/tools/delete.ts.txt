// ── delete_todo and delete_event: one handler for both ──

import type { ItemKind, QueryEngine } from '../caldav/query.ts'
import { etagSchema, reply, requiredString } from './args.ts'
import type { ToolRegistry } from './index.ts'

/** How each tool names the item it deletes, and the tools that return its etag. */
const ITEMS: Record<ItemKind, { tool: string; item: string; label: string; readers: string }> = {
  VTODO: { tool: 'delete_todo', item: 'a task', label: 'Task', readers: 'query_todos or get_todo' },
  VEVENT: {
    tool: 'delete_event',
    item: 'an event',
    label: 'Event',
    readers: 'query_events or get_event',
  },
}

/** Register the tool that deletes a task (`VTODO`) or an event (`VEVENT`) by URL and etag. */
export function registerDeleteTool(mcp: ToolRegistry, engine: QueryEngine, kind: ItemKind): void {
  const { tool, item, label, readers } = ITEMS[kind]
  mcp.registerTool(
    {
      name: tool,
      title: `Delete ${item}`,
      annotations: { readOnlyHint: false, destructiveHint: true },
      description: `Delete ${item} if it has not changed since you read it`,
      inputSchema: {
        type: 'object',
        properties: {
          url: { type: 'string', description: `${label} URL` },
          etag: etagSchema(readers),
        },
        required: ['url', 'etag'],
      },
    },
    async (args) => {
      const url = requiredString(args, 'url')
      const deleted = reply(await engine.deleteObject(url, requiredString(args, 'etag'), kind))
      return deleted === null ? { success: true, url } : deleted
    },
  )
}
