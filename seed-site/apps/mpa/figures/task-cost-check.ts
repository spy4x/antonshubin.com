import { type } from "arktype"
import type { TaskCostData } from "./task-cost.ts"

const task = type({
  pr: "number.integer > 0",
  task: "string > 0",
  without: "number > 0",
  with: "number > 0",
  minWithout: "number > 0",
  minWith: "number > 0",
  mapCalls: "number.integer >= 0",
  "pushed?": "number.integer >= 0",
  reviewWithout: "string",
  reviewWith: "string",
  "excluded?": "string > 0",
})

const schema = type({
  measured: "string > 0",
  note: "string",
  pull: task.array().atLeastLength(1),
  push: task.array().atLeastLength(1),
})

/** Checks a data file's contents and throws naming the first problem. */
export function readTaskCostData(raw: unknown): TaskCostData {
  const data = schema(raw)
  if (data instanceof type.errors) {
    throw new Error(`trail-code-claude-code-test.json: ${data.summary}`)
  }
  return data
}
