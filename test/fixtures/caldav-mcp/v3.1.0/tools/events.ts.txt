// ── Event tools: query_events, get_event, create_event, update_event, delete_event ──

import { IcalDateKind } from '@spy4x/time/ical'
import { AlarmRelated, type EventPatch } from '@spy4x/time/ical-tasks'
import { READ_ONLY, type ToolRegistry } from './index.ts'
import { DEFAULT_LIMIT, MAX_LIMIT, type QueryEngine } from '../caldav/query.ts'
import { compact } from '../caldav/present.ts'
import { registerDeleteTool } from './delete.ts'
import {
  alarmsSchema,
  type Args,
  BOOLEAN,
  dateSchema,
  etagSchema,
  FAILED_CALENDARS,
  INTEGER,
  nullableAlarms,
  nullableDate,
  nullableString,
  nullableStringList,
  nullableTags,
  objectSchema,
  optionalEndInstant,
  optionalInstant,
  optionalInteger,
  optionalString,
  reply,
  requiredString,
  STRING,
  STRINGS,
} from './args.ts'

const ETAG = etagSchema('query_events or get_event')

/** What `query_events` returns: `EventQueryResult` in caldav/types.ts. */
const EVENT_QUERY_RESULT = objectSchema({
  total: INTEGER,
  upcoming: INTEGER,
  truncated: BOOLEAN,
  events: {
    type: 'array',
    items: objectSchema({
      url: STRING,
      etag: { type: ['string', 'null'] },
      summary: STRING,
      start: STRING,
      end: STRING,
      location: STRING,
      status: STRING,
      repeats: BOOLEAN,
      calendar: STRING,
    }, ['url', 'etag', 'calendar']),
  },
  unreadable: INTEGER,
  failedCalendars: FAILED_CALENDARS,
}, ['total', 'upcoming', 'truncated', 'events'])

function eventFields(nullable: boolean) {
  const t = (type: string) => (nullable ? [type, 'null'] : type)
  const clear = nullable ? '; null clears it' : ''
  return {
    summary: { type: 'string', description: 'Title' },
    description: { type: t('string'), description: `Notes${clear}` },
    location: { type: t('string'), description: `Location${clear}` },
    start: dateSchema('Start'),
    end: dateSchema(
      'End, after start. A whole-day end is exclusive: a one-day event on 2026-10-20 ends ' +
        `2026-10-21${nullable ? '' : '. Default for a whole-day start: the next day'}`,
      nullable,
    ),
    categories: { type: t('array'), items: { type: 'string' }, description: `Tags${clear}` },
    alarms: alarmsSchema('start', nullable),
    rrule: { type: t('string'), description: `Repeat rule, such as FREQ=WEEKLY;BYDAY=TU${clear}` },
  }
}

function readPatch(args: Args): EventPatch {
  const patch: EventPatch = {
    summary: nullableString(args, 'summary'),
    description: nullableString(args, 'description'),
    location: nullableString(args, 'location'),
    start: nullableDate(args, 'start'),
    end: nullableDate(args, 'end'),
    categories: nullableTags(args, 'categories'),
    rrule: nullableString(args, 'rrule'),
    alarms: nullableAlarms(args, 'alarms', AlarmRelated.Start),
  }
  if (patch.summary === null) throw new Error('summary cannot be cleared')
  if (patch.start === null) throw new Error('start cannot be cleared')
  return compact(patch)
}

export function registerEventTools(mcp: ToolRegistry, engine: QueryEngine): void {
  mcp.registerTool(
    {
      name: 'query_events',
      title: 'Search events',
      description: 'Search events across all calendars. Returns counts and a compact list ' +
        'sorted by start.',
      outputSchema: EVENT_QUERY_RESULT,
      annotations: READ_ONLY,
      inputSchema: {
        type: 'object',
        properties: {
          calendarUrl: { type: 'string', description: 'Only this calendar (from list_calendars)' },
          calendarUrls: {
            ...STRINGS,
            description: 'Only these calendars (from list_calendars), in one call; any that ' +
              'cannot hold events are skipped. Exclusive with calendarUrl',
          },
          dateFrom: dateSchema('Only events that end after this'),
          dateTo: dateSchema(
            'Only events that start before this; a whole day includes that day, so dateFrom ' +
              'and dateTo both 2026-10-20 give that day',
          ),
          text: { type: 'string', description: 'Text in summary, description or location' },
          limit: {
            type: 'integer',
            description: `Most events listed (default ${DEFAULT_LIMIT}, max ${MAX_LIMIT})`,
          },
        },
      },
    },
    async (args) =>
      reply(
        await engine.queryEvents({
          calendarUrl: optionalString(args, 'calendarUrl'),
          calendarUrls: nullableStringList(args, 'calendarUrls') ?? undefined,
          from: optionalInstant(args, 'dateFrom', engine.zone),
          to: optionalEndInstant(args, 'dateTo', engine.zone),
          text: optionalString(args, 'text'),
          limit: optionalInteger(args, 'limit', 1, MAX_LIMIT),
        }),
      ),
  )

  mcp.registerTool(
    {
      name: 'get_event',
      title: 'Get an event',
      annotations: READ_ONLY,
      description: 'Get one event by URL with every field and the etag to edit it with',
      inputSchema: {
        type: 'object',
        properties: { url: { type: 'string', description: 'Event URL from query_events' } },
        required: ['url'],
      },
    },
    async (args) => reply(await engine.getEvent(requiredString(args, 'url'))),
  )

  mcp.registerTool(
    {
      name: 'create_event',
      title: 'Create an event',
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false },
      description: 'Create an event in a calendar. Returns its url, uid and etag.',
      inputSchema: {
        type: 'object',
        properties: {
          calendarUrl: { type: 'string', description: 'Calendar URL from list_calendars' },
          uid: { type: 'string', description: 'UID to give the event; default: a new UUID' },
          ...eventFields(false),
        },
        required: ['calendarUrl', 'summary', 'start'],
      },
    },
    async (args) => {
      const calendarUrl = requiredString(args, 'calendarUrl')
      requiredString(args, 'summary')
      requiredString(args, 'start')
      const patch = readPatch(args)
      if (patch.start?.kind !== IcalDateKind.Date) requiredString(args, 'end')
      return reply(await engine.createEvent(calendarUrl, patch, optionalString(args, 'uid')))
    },
  )

  mcp.registerTool(
    {
      name: 'update_event',
      title: 'Change an event',
      // Overwrites the fields it is given.
      annotations: { readOnlyHint: false, destructiveHint: true },
      description:
        'Change an event. Only the fields you pass change; guests, reminders (unless you ' +
        'pass alarms), repeat rules, time zones and exceptions are kept.',
      inputSchema: {
        type: 'object',
        properties: {
          url: { type: 'string', description: 'Event URL' },
          etag: ETAG,
          ...eventFields(true),
        },
        required: ['url', 'etag'],
      },
    },
    async (args) =>
      reply(
        await engine.updateEvent(
          requiredString(args, 'url'),
          requiredString(args, 'etag'),
          readPatch(args),
        ),
      ),
  )

  registerDeleteTool(mcp, engine, 'VEVENT')
}
