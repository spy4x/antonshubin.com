/** The words `/tools/issuemill` prints besides its `TOOLS` entry. */
export const ISSUEMILL_WORDS = {
  heroLine:
    `I run it every day on my own projects. For a team, I set it up on your machine and your subscription.`,
  yourself:
    `Not yet. The source will open under AGPL-3.0, free to run on your own server. It has no date yet.`,
  buildLine:
    `I set up the same workflow on your team's repositories, with your rules and your budget.`,
  offerLink: (offer: string) => `See the ${offer} offer`,
  site: `issuemill.com`,
} as const
