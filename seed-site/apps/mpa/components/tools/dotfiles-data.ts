/** The words of `/tools/dotfiles`, the same as the live page's. */
export const WORKFLOW_WORDS = {
  intro:
    `AI agents write most of my code. A separate agent reviews every change. I set a daily budget and review the work myself every week.`,
  changeTitle: `How a change gets through`,
  steps: [
    {
      name: `Written issue.`,
      text: `I start with what needs to change and how we’ll know it works.`,
    },
    {
      name: `Failing test.`,
      text:
        `For a bug fix, the coding agent first writes a test and watches it fail. That tells me the test can catch the bug.`,
    },
    {
      name: `Independent review.`,
      text:
        `A separate reviewer agent checks the change against the issue. Once, an agent said its tests covered every case. The reviewer found two missing cases and rejected the change.`,
    },
    {
      name: `Automated checks.`,
      text: `The project’s checks have to pass before the change can merge.`,
    },
  ],
  rulesTitle: `Where my rules came from`,
  incident:
    `One of my agents merged a stranger’s contribution under my name. I’d told it when to merge, but I’d left out whose work it could merge. Now it has to check the author and wait for my permission before acting on someone else’s contribution.`,
  weeklyTitle: `What I check every week`,
  budget:
    `When the daily budget runs out, new runs stop. Agents already working finish their tasks.`,
  audit:
    `Every week I read the code and go through the agents’ sessions. I look for where they got stuck, what it cost and which rule or check I need to change.`,
  offer: {
    label: `See how I set this up for your team`,
    href: `/catalog/cto-advisory-retainer#ai-development-workflow`,
  },
} as const
