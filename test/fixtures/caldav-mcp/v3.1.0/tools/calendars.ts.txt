// ── Calendar tools: list_calendars, make_calendar, delete_calendar ──

import { READ_ONLY, type ToolRegistry } from './index.ts'
import type { QueryEngine } from '../caldav/query.ts'
import {
  BOOLEAN,
  objectSchema,
  optionalString,
  reply,
  requiredString,
  STRING,
  STRINGS,
} from './args.ts'

const COMPONENTS = ['VEVENT', 'VTODO', 'VJOURNAL']

const CALENDAR = objectSchema({
  url: STRING,
  displayName: STRING,
  components: STRINGS,
  color: STRING,
  ctag: STRING,
  subscribed: BOOLEAN,
}, ['url', 'displayName', 'components'])

export function registerCalendarTools(mcp: ToolRegistry, engine: QueryEngine): void {
  mcp.registerTool(
    {
      name: 'list_calendars',
      title: 'List calendars',
      description: 'List the calendars with the components they hold (empty means any) and ' +
        'colors. A calendar subscription (an external feed) has subscribed: true: its events can ' +
        'be read but not changed.',
      inputSchema: { type: 'object', properties: {} },
      // An object, not a bare list: MCP structured content must be one.
      outputSchema: objectSchema({ calendars: { type: 'array', items: CALENDAR } }, ['calendars']),
      annotations: READ_ONLY,
    },
    async () => {
      const listed = reply(await engine.listCalendars())
      return 'error' in listed ? listed : { calendars: listed }
    },
  )

  mcp.registerTool(
    {
      name: 'delete_calendar',
      title: 'Delete a calendar',
      annotations: { readOnlyHint: false, destructiveHint: true },
      description: 'Delete a calendar and every event and task in it. Only a URL that ' +
        'list_calendars returns is accepted.',
      inputSchema: {
        type: 'object',
        properties: {
          url: { type: 'string', description: 'Calendar URL from list_calendars' },
        },
        required: ['url'],
      },
    },
    async (args) => {
      const deleted = reply(await engine.deleteCalendar(requiredString(args, 'url')))
      return 'error' in deleted ? deleted : { success: true, url: deleted.url }
    },
  )

  mcp.registerTool(
    {
      name: 'make_calendar',
      title: 'Create a calendar',
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false },
      description: "Create a calendar in the user's calendar home. Returns its url.",
      inputSchema: {
        type: 'object',
        properties: {
          displayName: { type: 'string', description: 'Calendar display name' },
          components: {
            type: 'array',
            items: { type: 'string', enum: COMPONENTS },
            description: 'Component types it holds (default: VEVENT, VTODO)',
          },
          color: { type: 'string', description: 'Color, such as #FF542B' },
        },
        required: ['displayName'],
      },
    },
    async (args) => {
      const components = args['components'] ?? ['VEVENT', 'VTODO']
      if (
        !Array.isArray(components) || components.length === 0 ||
        !components.every((c) => COMPONENTS.includes(c))
      ) {
        throw new Error(`components must be a non-empty array of ${COMPONENTS.join(', ')}`)
      }
      const made = reply(
        await engine.makeCalendar(
          requiredString(args, 'displayName'),
          components,
          optionalString(args, 'color'),
        ),
      )
      return 'error' in made ? made : { success: true, ...made }
    },
  )
}
