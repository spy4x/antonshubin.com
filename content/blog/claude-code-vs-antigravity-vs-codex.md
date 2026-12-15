---
title: "Claude Code vs Antigravity vs Codex on 10 real GitHub issues"
seoTitle: "Claude Code vs Antigravity vs Codex: tasks per $200"
description: "Six models, ten real GitHub issues, two AI reviewers. How many finished tasks each $200 plan buys on Claude Code, Antigravity and Codex, with raw data."
tldr:
  - "On a $200 plan, Claude Code with Opus 5.5 and Antigravity with Gemini 4 Neon buy about the same work: 8,340 and 7,416 finished tasks a month in theory, at $1.28 and $1.25 a task."
  - "Codex with GPT-6.3 Astra wrote the smallest diffs, but its plan fits 1,651 to 3,167 tasks a month, and it quietly spawned subagents that cost a third of its first-round bill."
  - "Gemini 4 Hydrogen does the most tasks per $200 and missed more edge cases. Gemini 4 Carbon cost the most and scored the lowest as an implementer."
  - "On Neon against Opus, each vendor's AI reviewer preferred its own vendor's model. A benchmark graded by one AI reviewer is not fair: use two from different vendors."
intro: "I have all three $200 coding plans, Claude Code, Antigravity and Codex, and wanted to know which one should do which job. So I gave six of their models the same ten open issues from my own repositories, had two AI reviewers from different vendors grade every patch blind, and counted how much finished work each plan's weekly limit buys. It's for developers and founders choosing a plan, or splitting work between them."
publishedAt: "2026-12-15"
readTime: 10
coverImage: "/img/blog/claude-code-vs-antigravity-vs-codex/cover.png"
coverAlt: "The Spider-Man pointing meme with three Spider-Men pointing at each other, labelled \"Claude Code\", \"Antigravity\" and \"Codex\"."
coverSize: "600x551"
topic: "ai-mcp"
---

A $200 plan buys about the same amount of finished work on Claude Code with
Claude Opus 5.5 as on Antigravity with Gemini 4 Neon: **8,340 and 7,416 tasks a
month**, each one passing the checks and two AI reviewers, if you could keep the
agents busy around the clock. Codex with GPT-6.3 Astra buys 1,651 to 3,167 of
them. Antigravity's cheap Gemini 4 Hydrogen tops the chart at 13,633, with more
missed edge cases.

That's ten real issues from my own repositories, one run per model, on 15
December 2026. What that does not prove is
[further down](#what-do-these-numbers-not-show).

## Why not compare what each plan is worth in API dollars?

The usual way to compare plans is to price a week of usage at API rates. Do that
with my measured weekly limits and Claude's $200 plan is worth about $10,675 a
month of API calls, Antigravity's $9,270, and Codex's $4,144 to $7,948. Claude
wins, done, close the tab.

Except each vendor writes its own price list. If Google doubled Neon's API price
tomorrow, Antigravity's plan would be "worth" twice as much, and not one more
line of code would get written. The dollars are a unit each vendor picks for
itself.

![The Always Has Been meme: an astronaut looking at the Earth asks "Wait, each vendor sets its own API prices?" and the astronaut behind him, holding a gun, answers "Always has been"](/img/blog/claude-code-vs-antigravity-vs-codex/always-has-been.webp "Comparing API-dollar values across vendors compares three price lists.")

So I count tasks instead. A plan's tasks per month is its monthly limit in the
vendor's API dollars divided by what one finished task costs in the same
vendor's API dollars. The list price sits on both sides of that division and
cancels out. What's left is work.

Codex adds a twist of its own. Its meter seems to count cached prompt reads for
much less than their list price: one clean week of mine showed 1% of the limit
used after $8.25 of work, and still 1% after $27.42.

## How I tested it

I took ten open issues from six of my public repositories:
[caldav-tasks-web](https://github.com/spy4x/caldav-tasks-web),
[mig](https://github.com/spy4x/mig),
[caldav-mcp](https://github.com/spy4x/caldav-mcp),
[rostok](https://github.com/spy4x/rostok),
[antonshubin.com](https://github.com/spy4x/antonshubin.com) and
[dotfiles](https://github.com/spy4x/dotfiles). They range from calendar
recurrence rules and a booking form's rate limit to security headers on an error
page and a guard in a shell tool. Small, real, each with a clear "done".

Six models got every issue, at medium reasoning effort, through each vendor's
own command-line agent:

- **Claude Code:** Claude Opus 5.5 and Claude Fable 5.2.
- **Antigravity:** Gemini 4 Hydrogen, Gemini 4 Neon and Gemini 4 Carbon.
- **Codex:** GPT-6.3 Astra.

That's 60 runs. Each ran in a fresh copy of the repository with its git remote
removed, so no agent could push or touch the real issue. Every result then went
through three gates:

1. **The repository's own check:** format, lint, type check and tests, in a
   clean clone.
2. **A test-revert check:** I put the production code back as it was, kept the
   new tests, and ran them again. They had to fail. A test that passes without
   the fix tests nothing.
3. **Two blind AI reviewers:** Gemini 4 Carbon High and Claude Fable 5.2 High
   graded an anonymised diff, with no author, no model name and no tools. A
   patch either of them sent back got a fix round, at most two.

All 60 runs passed all three gates within three rounds. On top of that, both
reviewers ranked the six first-round patches of each task side by side and
scored them from 1 to 10.

Every token was priced at the vendor's API list price as of 15 December 2026,
subagents included. The weekly limits come from my own usage logs, priced the
same way: full weeks measured from 0% to 100% of the meter, except Codex's upper
figure, which comes from a week that reached only 1%. A month is 4.3481 weeks.

## How many finished tasks does each $200 plan buy?

![Bar chart of finished tasks per $200 month: Hydrogen on Antigravity 13,633; Opus 5.5 on Claude Code 8,340; Neon on Antigravity 7,416; Fable 5.2 on Claude Code 5,678; Astra on Codex 1,651 to 3,167 or more; Carbon on Antigravity 1,779](/img/blog/claude-code-vs-antigravity-vs-codex/tasks-per-200.svg "Finished tasks a $200 plan's weekly limit pays for in a month, in theory.")

| Model             | Plan        | Finished tasks per $200 month | API $ per task |  Plan $ per task | Blind score (1–10) |
| ----------------- | ----------- | ----------------------------: | -------------: | ---------------: | -----------------: |
| Gemini 4 Hydrogen | Antigravity |                        13,633 |          $0.68 |           $0.015 |               6.53 |
| Claude Opus 5.5   | Claude Code |                         8,340 |          $1.28 |           $0.024 |               6.65 |
| Gemini 4 Neon     | Antigravity |                         7,416 |          $1.25 |           $0.027 |               7.22 |
| Claude Fable 5.2  | Claude Code |                         5,678 |          $1.88 |           $0.035 |               6.29 |
| GPT-6.3 Astra     | Codex       |               1,651 to 3,167+ |          $2.51 | $0.063 to $0.121 |               6.47 |
| Gemini 4 Carbon   | Antigravity |                         1,779 |          $5.21 |           $0.112 |               5.65 |

"API $ per task" is what one finished task cost at the vendor's list prices, fix
rounds included. "Plan $ per task" is $200 divided by the month's tasks: what
each one costs you on the plan, if you use the whole limit.

Opus 5.5 and Neon are the real story. They cost the same per task, $1.28 and
$1.25, and they tied 5–5 when the reviewers compared them task by task. Opus
ends up ahead only because Claude's weekly limit is the bigger one.

![Bar chart of API dollars per finished task: Hydrogen $0.68, Neon $1.25, Opus 5.5 $1.28, Fable 5.2 $1.88, Astra $2.51, Carbon $5.21](/img/blog/claude-code-vs-antigravity-vs-codex/cost-per-task.svg "What one finished task cost at each vendor's API list prices.")

## Which model wrote the best code?

Neon got the best blind score, 7.22 out of 10, averaged over both reviewers.
Against Opus it won five tasks and lost five, so "best" here means "best by a
nose".

Hydrogen is the interesting one. It cost about half as much as Neon in total,
was cheaper on every one of the ten tasks, and all ten of its first tries passed
the checks. Yet Neon beat it on seven tasks out of ten, and the reviewers
flagged 19 wrong behaviours in Hydrogen's patches against 13 in Neon's. Cheap
and green is not the same as right.

![The Two Buttons meme: one button says "Half the price", the other "Fewer missed edge cases", and a sweating man below is labelled "Me picking Hydrogen or Neon"](/img/blog/claude-code-vs-antigravity-vs-codex/two-buttons.webp "Hydrogen or Neon: the choice is price or edge cases.")

Carbon, Antigravity's biggest model, was the surprise in the wrong direction. It
broke the checks on four of its ten first tries, cost $5.21 a task and scored
lowest. Fable 5.2 lists at twice Carbon's price and still cost $1.88 a task,
because it got there in far fewer steps. It's the same lesson as
[Opus 5.5 against Sonnet 5](/blog/opus-5-5-vs-sonnet-5-agent-costs): in agent
work you pay for steps, so the price list tells you little.

Astra wrote the tightest code: 95 changed lines per task on average, against 117
for Opus and 228 for Neon. If you review every diff yourself, that counts for
something.

## Why grade with two AI reviewers?

Because each reviewer liked its own family. On Neon against Opus, the Gemini
reviewer picked Neon six times out of ten, and the Claude reviewer picked Opus
six times out of ten. On single-patch reviews, the Claude reviewer passed Opus's
first try on eight tasks; the Gemini reviewer, on five.

![The Gus Fring "We are not the same" meme: "The Gemini judge picked Gemini Neon", "The Claude judge picked Claude Opus", "We are not the same"](/img/blog/claude-code-vs-antigravity-vs-codex/judges.webp "Each reviewer leaned toward its own vendor's model.")

So a benchmark graded by one vendor's model leans toward that vendor. That's why
every patch here needed both reviewers to pass, and why the scores above are the
mean of the two. The two agreed on pass or fail in 77% of first-round reviews:
often, not always.

## What did Codex do that its log didn't show?

Astra didn't work alone. Across the ten first-round runs it spawned 18 subagents
of its own, reviewers and designers, and `codex exec --json` printed none of
them. I found them in `~/.codex/sessions`, matched to their parent run.

They cost $7.34 on top of the $13.68 the log accounted for: about a third of
Codex's first-round bill. Without them its cost per task would be $1.78 and its
plan would fit 2,328 to 4,465 tasks a month, if the quality held without its
in-house reviewers. I didn't test that.

![The Scooby-Doo mask reveal meme: Fred, labelled "What Codex really cost", holds a ghost labelled "$13.68 in the JSON output", then pulls off the mask to show the villain labelled "$21.02 with 18 hidden subagents"](/img/blog/claude-code-vs-antigravity-vs-codex/codex-unmasked.webp "Codex's first-round bill, before and after counting its subagents.")

If you track Codex costs from its JSON output, you are probably undercounting.

## What else comes with each $200 plan?

Checked on 15 December 2026 on each vendor's own page:

- **Claude Ultra, $200 a month:** "$200 a month in API credits" for the Claude
  Platform, and "No 5-hour limit for verified accounts"
  ([Claude pricing](https://claude.com/pricing)).
- **ChatGPT Pro:** now in $100, $200 and $500 tiers. The $200 tier includes $200
  a month in API credits, which expire at the end of each billing cycle
  ([OpenAI](https://developers.openai.com/api/docs/guides/chatgpt-api-credits)).
  The plan page also lists "Longer ChatGPT and Codex sessions"
  ([ChatGPT pricing](https://chatgpt.com/pricing)).
- **Google AI Ultra 20x:** $199.99 a month. It lists $100 a month in Google
  Cloud credits, 30 TB of storage shared with up to five people, a YouTube
  Premium Family plan in over 100 countries, and the highest Antigravity rate
  limits ([Google AI plans](https://gemini.google/subscriptions/)).

![The Oprah "You get a car" meme with the captions "You get API credits!" and "And you get YouTube Premium Family!"](/img/blog/claude-code-vs-antigravity-vs-codex/oprah.webp "Two plans add API credits; Google adds the family perks.")

I left these out of the numbers on purpose. API credits are worth $200 only if
you'd spend that on the API anyway, and YouTube Premium is worth whatever your
household thinks it's worth. Count them yourself.

## What do these numbers not show?

- **The monthly counts are capacity, not a forecast.** At 682 seconds per first
  round, the 1,918 Opus tasks a week take about 363 hours of agent time, and a
  week has 168. You'd need at least three agents working day and night, before
  any fix round.
- **Codex is a range because I measured two different weeks.** The low end is a
  full week on GPT-6.2. The high end is a lower bound from a week on GPT-6.3
  Astra that only reached 1% of its meter.
- **Ten tasks, one run each, on my own small repositories.** TypeScript, Preact
  and shell, at medium effort only. With ten tasks, a 6–4 split is a coin toss.
- **The weekly limits come from my own logs, priced at list prices.** My other
  agents shared the Claude and Antigravity accounts during the test, so those
  limits come from full weeks I measured separately.
- **The reviewers are AI models.** Two of them, from two vendors, and both also
  competed. A person reading the 60 diffs might rank them differently.

![The One Does Not Simply meme: Boromir says "One does not simply fit 363 hours of agent work into a 168-hour week"](/img/blog/claude-code-vs-antigravity-vs-codex/one-does-not-simply.webp "The theoretical month needs several agents running around the clock.")

## Which plan gets which job?

What the numbers suggest:

- **Everyday implementation:** Opus 5.5 or Neon. Same cost per task, a tie on
  quality, so whichever plan has room this week.
- **Bulk, well-tested chores:** Hydrogen, with a second reviewer that looks for
  edge cases.
- **Not as an implementer:** Carbon. At medium effort it lost on cost and on
  quality. As a reviewer it picked Neon over Opus 6–4 where the Claude reviewer
  picked the other way, so pair it with a reviewer from another vendor.
- **Small, careful diffs:** Astra, with its subagents counted.

When I moved my agents from MiniMax M3 to Claude Code, I
[counted merged pull requests](/blog/claude-code-vs-minimax-m3-30-days). This
time I counted tasks per $200, and Claude's plan no longer looks alone at the
top.

## How do I rerun this on my repositories?

The raw data, every run with its tokens, costs, verdicts and the reviewers'
notes, is in
[the data file on GitHub](https://github.com/spy4x/antonshubin.com/blob/main/content/blog/data/claude-code-vs-antigravity-vs-codex.json).
The method fits in a list:

1. Pick ten open issues with a clear "done" from your own repositories.
2. Run each model headless on a fresh copy of the repository, at the same
   effort, one issue at a time.
3. Run your repository's check, then revert the production code and make sure
   the new tests fail.
4. Have two AI reviewers from different vendors grade the anonymised diff, and
   give failing patches a fix round or two.
5. Price every token at list price, subagents included, and divide your plan's
   weekly limit in the same dollars by the cost per finished task.

Then check which reviewer your favourite model is related to.
