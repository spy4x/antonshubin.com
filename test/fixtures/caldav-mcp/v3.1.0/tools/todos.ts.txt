// ── Todo tools: query_todos, get_todo, create_todo, update_todo, delete_todo ──

import { AlarmRelated } from '@spy4x/time/ical-tasks'
import { READ_ONLY, type ToolRegistry } from './index.ts'
import { DEFAULT_LIMIT, MAX_LIMIT, type QueryEngine } from '../caldav/query.ts'
import type { TodoChange } from '../caldav/types.ts'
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
  nullableInteger,
  nullableString,
  nullableStringList,
  nullableTags,
  objectSchema,
  optionalBoolean,
  optionalInstant,
  optionalInteger,
  optionalString,
  reply,
  requiredString,
  STRING,
  STRINGS,
  TODO_STATUS_ENUM,
  todoStatus,
} from './args.ts'

const ETAG = etagSchema('query_todos or get_todo')

/** One listed task: the fields of `TodoSummary` and, with `detail`, of `TodoDetail`. */
const TODO_ITEM = objectSchema({
  url: STRING,
  etag: { type: ['string', 'null'] },
  calendar: STRING,
  calendarUrl: STRING,
  uid: STRING,
  summary: STRING,
  description: STRING,
  status: STRING,
  priority: INTEGER,
  start: STRING,
  due: STRING,
  completed: STRING,
  percentComplete: INTEGER,
  categories: STRINGS,
  parent: STRING,
  relatedTo: { type: 'array', items: objectSchema({ uid: STRING, type: STRING }, ['uid']) },
  rrule: STRING,
  sortOrder: INTEGER,
  repeats: BOOLEAN,
  reminders: { type: 'array', items: objectSchema({ action: STRING, trigger: STRING }) },
}, ['url', 'etag'])

/** What `query_todos` returns: `TodoQueryResult` in caldav/types.ts. */
const TODO_QUERY_RESULT = objectSchema({
  total: INTEGER,
  byStatus: { type: 'object', additionalProperties: INTEGER },
  byPriority: objectSchema(
    { high: INTEGER, medium: INTEGER, low: INTEGER, none: INTEGER },
    ['high', 'medium', 'low', 'none'],
  ),
  overdue: INTEGER,
  truncated: BOOLEAN,
  todos: { type: 'array', items: TODO_ITEM },
  unreadable: INTEGER,
  failedCalendars: FAILED_CALENDARS,
}, ['total', 'byStatus', 'byPriority', 'overdue', 'truncated', 'todos'])

/** Schema of the fields create_todo and update_todo share; `nullable` lets update clear them. */
function todoFields(nullable: boolean) {
  const t = (type: string) => (nullable ? [type, 'null'] : type)
  const clear = nullable ? '; null clears it' : ''
  return {
    summary: { type: 'string', description: 'Title' },
    description: { type: t('string'), description: `Notes, any length${clear}` },
    categories: {
      type: t('array'),
      items: { type: 'string' },
      description: `Tags; replaces the whole list${clear}`,
    },
    due: dateSchema('Due date', nullable),
    start: dateSchema('Start date (DTSTART)', nullable),
    alarms: alarmsSchema('due', nullable),
    priority: { type: t('integer'), description: `1 (highest) to 9 (lowest)${clear}` },
    status: {
      type: t('string'),
      enum: nullable ? [...TODO_STATUS_ENUM, null] : TODO_STATUS_ENUM,
      description: 'COMPLETED completes the task like Tasks.org: a repeating task moves to its ' +
        'next due date and stays open. NEEDS-ACTION on a completed task reopens it.',
    },
    percentComplete: { type: t('integer'), description: `0 to 100${clear}` },
    parent: {
      type: t('string'),
      description: `UID of the parent task (its \`uid\` from get_todo)${clear}`,
    },
    rrule: {
      type: t('string'),
      description: `Repeat rule, such as FREQ=WEEKLY;BYDAY=MO${
        nullable ? '; null ends the series' : ''
      }`,
    },
    sortOrder: {
      type: t('integer'),
      description: `Manual order (X-APPLE-SORT-ORDER) that Tasks.org sorts by${clear}`,
    },
  }
}

function readChange(args: Args): TodoChange {
  const change: TodoChange = {
    summary: nullableString(args, 'summary'),
    description: nullableString(args, 'description'),
    categories: nullableTags(args, 'categories'),
    due: nullableDate(args, 'due'),
    start: nullableDate(args, 'start'),
    priority: nullableInteger(args, 'priority', 1, 9),
    status: todoStatus(args, 'status'),
    percentComplete: nullableInteger(args, 'percentComplete', 0, 100),
    parent: nullableString(args, 'parent'),
    rrule: nullableString(args, 'rrule'),
    sortOrder: nullableInteger(args, 'sortOrder', -(2 ** 31), 2 ** 31 - 1),
    alarms: nullableAlarms(args, 'alarms', AlarmRelated.End),
  }
  if (change.summary === null) throw new Error('summary cannot be cleared')
  return compact(change)
}

export function registerTodoTools(mcp: ToolRegistry, engine: QueryEngine): void {
  mcp.registerTool(
    {
      name: 'query_todos',
      title: 'Search tasks',
      outputSchema: TODO_QUERY_RESULT,
      annotations: READ_ONLY,
      description: 'Search tasks across all calendars. Returns counts and a compact list ' +
        '(url, etag, summary, status, due, priority) sorted by due date; open tasks only (not ' +
        'completed, not cancelled) unless status is set or includeCompleted is true. Set detail ' +
        'for full fields.',
      inputSchema: {
        type: 'object',
        properties: {
          calendarUrl: { type: 'string', description: 'Only this calendar (from list_calendars)' },
          calendarUrls: {
            ...STRINGS,
            description: 'Only these calendars (from list_calendars), in one call; any that ' +
              'cannot hold tasks are skipped. Exclusive with calendarUrl',
          },
          status: {
            type: 'string',
            enum: TODO_STATUS_ENUM,
            description: 'Only this status; a task without one counts as NEEDS-ACTION',
          },
          text: { type: 'string', description: 'Case-insensitive text in summary or description' },
          dueBefore: dateSchema('Only tasks due before this'),
          priority: {
            type: 'object',
            properties: {
              min: { type: 'integer', description: 'Min priority (1=highest, 9=lowest)' },
              max: { type: 'integer', description: 'Max priority' },
            },
            description: 'Priority range; tasks without a priority are left out',
          },
          includeCompleted: {
            type: 'boolean',
            description: 'Also list completed and cancelled tasks',
          },
          detail: {
            type: 'boolean',
            description: 'Full fields (description, categories, parent, rrule, reminders, …)',
          },
          limit: {
            type: 'integer',
            description: `Most tasks listed (default ${DEFAULT_LIMIT}, max ${MAX_LIMIT})`,
          },
        },
      },
    },
    async (args) => {
      const priority = args['priority']
      if (priority !== undefined && (typeof priority !== 'object' || priority === null)) {
        throw new Error('priority must be an object with min and max')
      }
      const range = priority as Args | undefined
      return reply(
        await engine.queryTodos({
          calendarUrl: optionalString(args, 'calendarUrl'),
          calendarUrls: nullableStringList(args, 'calendarUrls') ?? undefined,
          status: todoStatus(args, 'status') ?? undefined,
          text: optionalString(args, 'text'),
          dueBefore: optionalInstant(args, 'dueBefore', engine.zone),
          priority: range
            ? { min: optionalInteger(range, 'min', 1, 9), max: optionalInteger(range, 'max', 1, 9) }
            : undefined,
          includeCompleted: optionalBoolean(args, 'includeCompleted'),
          detail: optionalBoolean(args, 'detail'),
          limit: optionalInteger(args, 'limit', 1, MAX_LIMIT),
        }),
      )
    },
  )

  mcp.registerTool(
    {
      name: 'get_todo',
      title: 'Get a task',
      annotations: READ_ONLY,
      description: 'Get one task by URL with every field, its uid and the etag to edit it with',
      inputSchema: {
        type: 'object',
        properties: { url: { type: 'string', description: 'Task URL from query_todos' } },
        required: ['url'],
      },
    },
    async (args) => reply(await engine.getTodo(requiredString(args, 'url'))),
  )

  mcp.registerTool(
    {
      name: 'create_todo',
      title: 'Create a task',
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false },
      description: 'Create a task in a calendar. Returns its url, uid and etag.',
      inputSchema: {
        type: 'object',
        properties: {
          calendarUrl: { type: 'string', description: 'Calendar URL from list_calendars' },
          uid: { type: 'string', description: 'UID to give the task; default: a new UUID' },
          ...todoFields(false),
        },
        required: ['calendarUrl', 'summary'],
      },
    },
    async (args) => {
      const calendarUrl = requiredString(args, 'calendarUrl')
      requiredString(args, 'summary')
      return reply(
        await engine.createTodo(calendarUrl, readChange(args), optionalString(args, 'uid')),
      )
    },
  )

  mcp.registerTool(
    {
      name: 'update_todo',
      title: 'Change a task',
      // Overwrites the fields it is given.
      annotations: { readOnlyHint: false, destructiveHint: true },
      description:
        'Change a task. Only the fields you pass change; reminders (unless you pass alarms), ' +
        'repeat rules, links and fields this tool does not know are kept.',
      inputSchema: {
        type: 'object',
        properties: {
          url: { type: 'string', description: 'Task URL' },
          etag: ETAG,
          ...todoFields(true),
        },
        required: ['url', 'etag'],
      },
    },
    async (args) =>
      reply(
        await engine.updateTodo(
          requiredString(args, 'url'),
          requiredString(args, 'etag'),
          readChange(args),
        ),
      ),
  )

  registerDeleteTool(mcp, engine, 'VTODO')
}
