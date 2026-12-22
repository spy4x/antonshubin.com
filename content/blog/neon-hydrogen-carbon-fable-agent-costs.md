---
title: "Neon vs Hydrogen, Carbon vs Fable 5.2: when a 2x pricier model costs 2.8x less (and when it doesn't)"
seoTitle: "When a 2x pricier coding model costs 2.8x less"
description: "Claude Fable 5.2's tokens cost twice Gemini 4 Carbon's, yet its bill on ten real issues was 2.8x lower. Inside Gemini 4, the cheap model just stayed cheap."
tldr:
  - "Fable 5.2 lists at twice Carbon's token price, yet cost 2.77 times less on ten real issues, because it made about a quarter of the calls."
  - "Inside Gemini 4 there was no reversal: Hydrogen cost 0.54 times as much as Neon, but blind judges found more subtle edge-case bugs in its patches."
  - "Two blind judges from two vendors each graded their own vendor's models higher, even with every name and hash stripped from the diffs."
  - "What sets an agent's bill is price per call × calls per round × rounds. The token price is only the first of the three."
intro: "In September I found that a model twice as expensive per token cost me half as much per line of code. I wanted to know if that holds for Gemini 4 too, so I gave six models the same ten real GitHub issues and had two blind judges from two vendors grade the results. It's for anyone choosing which model runs their coding agents."
publishedAt: "2026-12-15"
readTime: 10
coverImage: "/img/blog/neon-hydrogen-carbon-fable-agent-costs/cover.png"
coverAlt: "The Anakin and Padme meme: Anakin says \"I'll pick Carbon over Fable 5.2\", Padme smiles \"Its tokens cost half, so it's cheaper, right?\", Anakin stares back \"$52.14 vs $18.81\", and Padme asks \"...Right?\"."
coverSize: "720x720"
topic: "ai-mcp"
---

Half of it does. Claude Fable 5.2 lists at twice the token price of Gemini 4
Carbon, and on ten real GitHub issues it cost 2.77 times less: $18.81 against
$52.14. That is the same shape I found with
[Opus 5.5 and Sonnet 5](/blog/opus-5-5-vs-sonnet-5-agent-costs). Inside Gemini
4, the cheap model was just cheap: Hydrogen cost 0.54 times as much as Neon, and
paid for it with more subtle edge-case bugs.

## Does the Opus-vs-Sonnet cost reversal happen inside Gemini 4 too?

In September a pricier model won on my bill because the cheaper one took six
times as many steps. So I expected the same trick from Gemini 4: Hydrogen at
half of Neon's token price, wandering around the repository until it cost more.

It didn't. Hydrogen made a median of 23.5 calls in its first round, Neon 24.
Same steps, half the price, half the bill. The reversal showed up somewhere I
didn't look for it: between Gemini 4 Carbon and Claude Fable 5.2.

![The Is This A Pigeon meme: a man points at a butterfly labelled "Hydrogen at 0.54x Neon's bill" and asks "Is this the Opus-vs-Sonnet reversal?"](/img/blog/neon-hydrogen-carbon-fable-agent-costs/pigeon.webp "Spoiler: no, it's a cheap model being cheap.")

### How I measured it

On 15 December 2026 I gave six models the same ten open issues from my public
repositories, at medium effort:

- Gemini 4 Hydrogen, Neon and Carbon, through Antigravity;
- Claude Opus 5.5 and Claude Fable 5.2, through Claude Code;
- GPT-6.3 Astra, through Codex.

Every run started from a fresh offline copy of the repository, with 20 minutes
per round. Its patch then had to pass the repository's own checks (format, lint,
types, tests) and a mutation check: I reverted the production change and the new
tests had to fail. Up to two fix rounds were allowed. All 60 runs passed within
three rounds. The ten tasks:

- **T01**,
  [caldav-tasks-web#193](https://github.com/spy4x/caldav-tasks-web/issues/193):
  keep a repeat rule's end date the right value type.
- **T02**, [mig#179](https://github.com/spy4x/mig/issues/179): form validation
  and a rate-limit quota, with Windows line endings.
- **T03**, [mig#178](https://github.com/spy4x/mig/issues/178): a race between
  two slot fetches in the booking flow.
- **T04**, [caldav-mcp#98](https://github.com/spy4x/caldav-mcp/issues/98):
  recurring-event overrides and floating excluded dates.
- **T05**,
  [caldav-tasks-web#192](https://github.com/spy4x/caldav-tasks-web/issues/192):
  reject years that aren't four digits.
- **T06**, [rostok#693](https://github.com/spy4x/rostok/issues/693): offline
  status counts files the backup never copies.
- **T07**,
  [antonshubin.com#781](https://github.com/spy4x/antonshubin.com/issues/781):
  security headers on the /500 page.
- **T08**,
  [antonshubin.com#784](https://github.com/spy4x/antonshubin.com/issues/784):
  escaping and links in the blog.
- **T09**, [dotfiles#565](https://github.com/spy4x/dotfiles/issues/565): a
  pull-request script run on the default branch.
- **T10**, [dotfiles#567](https://github.com/spy4x/dotfiles/issues/567): a rules
  check that tracks `cd` and flag values in a `gh` wrapper.

Two judges graded every round: Gemini 4 Carbon at high effort ("Carbon High")
and Claude Fable 5.2 at high effort ("Fable High"). A patch passed only when
both said so. They also ranked all six first-round patches of each task side by
side. More on how blind that was, and how blind it wasn't, below.

Costs are API list prices for every token, subagents included. The raw numbers
for all 60 runs and the price list are in
[one JSON file](/data/blog/neon-hydrogen-carbon-fable-agent-costs.json).

## Neon vs Hydrogen: half the price, twice the subtle edge-case bugs

Hydrogen was cheaper on all ten tasks: $6.80 in total against Neon's $12.49, or
$0.68 against $1.25 per passed task. Its checks were green on 10 of 10 tasks in
the first round, Neon's on 9.

The judges saw something the checks didn't. Side by side, Carbon High named 6
wrong behaviours in Hydrogen's patches and 3 in Neon's; Fable High named 13 in
Hydrogen's and 10 in Neon's. Head to head, Carbon High preferred Neon on 6 tasks
of 10 and Fable High on 8 of 10. Combined it was 7 to 2, with one tie, which on
ten tasks is a hint, not proof (sign test p = 0.18).

The clearest example is T07: add security headers to the /500 error page.
Hydrogen's first patch cost $0.67, its tests were green, and Carbon High passed
it. Fable High didn't, and in the side-by-side ranking both judges named the
same gap: the page's Content Security Policy had no render nonce. Hydrogen's
test checked `default-src` and `frame-ancestors`, so it had no reason to go red.
A second round fixed it, for $1.11 in total.

![The This Is Fine meme: the dog sits in a burning room under "Checks: green" and "Hydrogen's patch", then says "This is fine" next to "/500 CSP: no nonce"](/img/blog/neon-hydrogen-carbon-fable-agent-costs/fine.webp "Green checks test what the test author thought of.")

So Hydrogen is a real trade, not a trap: half the bill, and a reviewer who has
to read the edge cases for it. Three days later Google launched Gemini Helium,
and [Helium beat Hydrogen on ten issues](/blog/gemini-helium-vs-hydrogen).

## Carbon vs Fable 5.2: 2x pricier tokens, 3.6x fewer calls, 2.8x lower bill

Fable 5.2 costs $8 per million input tokens and $40 per million output; Carbon
costs $4 and $20. Here is what that bought, over ten tasks:

- **Calls.** Fable's median first round took 12.5 calls, Carbon's 45.5: 3.6
  times as many.
- **Context.** Carbon's median run peaked at 194,042 tokens of prompt, Fable's
  at 64,135. Every extra call re-reads a bigger pile.
- **Time.** 866 seconds per first round for Carbon on average, 405 for Fable.
- **Rounds.** Carbon broke its own checks on 4 of 10 tasks and needed 18 rounds
  in total; Fable needed 15.
- **Bill.** $52.14 against $18.81. Fable was cheaper on 10 tasks of 10.

And for all that, the judges couldn't separate them on quality: 5 to 5 under
Carbon High, 4 to 6 under Fable High (combined p = 1). Same verdict, 2.77 times
the money.

Carbon also wrote the most code: 299 changed lines per first-round patch on
average, against 117 for Opus 5.5 and 95 for Astra. T10 shows where those lines
go. The task: make a rules check notice flag values in a `gh` wrapper. Carbon's
first patch had 141 changed lines and failed review. The second had 340, the
third 461, including what Fable High called a hand-rolled parser of about 75
lines for short flags, which it filed under scope creep. It passed in the end,
for $10.32. Hydrogen did the same task in two rounds for $0.56.

![The Expanding Brain meme: four panels with a brain glowing brighter each time, captioned "Round 1: 141 lines", "Round 2: 340 lines", "Round 3: 461 lines" and "$10.32 for a task Hydrogen did for $0.56"](/img/blog/neon-hydrogen-carbon-fable-agent-costs/brain.webp "More lines, more enlightenment, more invoice.")

In fairness to Carbon, the cheaper fixes weren't clean either: Hydrogen's and
Opus's first patches for T10 both still let a secret through, by treating
`--remove-milestone` and `--comment` as flags that take a value.

Here are the raw token volumes of the first round, all ten tasks per model. To
compare the work and not the price list, each model's dollar figure prices its
tokens at the same neutral rate: $4 per million input tokens and cache writes,
$0.20 for cached reads, $20 for output.

- **Carbon: $36.35.** 2.93M fresh input, 59.7M cached reads, 635K output.
- **Hydrogen: $15.84.** 1.89M fresh input, 21.0M cached reads, 204K output.
- **Neon: $14.26.** 1.35M fresh input, 22.9M cached reads, 215K output.
- **Astra: $10.51.** 1.15M fresh input, 22.6M cached reads, 68K output.
- **Opus 5.5: $7.00.** 544 fresh input, 704K cache writes, 12.9M cached reads,
  80K output.
- **Fable 5.2: $4.92.** 268 fresh input, 566K cache writes, 7.63M cached reads,
  56K output.

At equal prices, Carbon did 7.4 times Fable's token work. The Gemini models
report no cache writes; the Claude ones cache almost everything they send, which
is why their fresh input is a few hundred tokens.

![Input price per million tokens against cost per passed task. Hydrogen $1.50 and $0.68, Neon $3.00 and $1.25, Carbon $4.00 and $5.21, Opus 5.5 $4.00 and $1.28, Fable 5.2 $8.00 and $1.88, Astra $8.00 and $2.51](/img/blog/neon-hydrogen-carbon-fable-agent-costs/price-vs-bill.svg)

## When does the pricier token win on total bill?

The bill for one passed task is three numbers multiplied:

- **price per call**: what one call costs, cached reads included;
- **calls per round**: how many calls the model makes before it says "done";
- **rounds per task**: one, plus a fix round for each failed review.

The token price only moves the first one, and less than you'd think. Cached
reads cost $0.20 per million on both Carbon and Fable, and they are most of the
tokens. So with tokens twice the price, one Fable call cost $0.090 against
Carbon's $0.073: 1.23 times as much, not 2. Carbon then made 2.8 times as many
calls per round and needed more rounds.

![The Two Buttons meme: a sweating man can't choose between a button labelled "Cheaper tokens" and one labelled "Fewer calls", captioned "Me, routing a coding agent"](/img/blog/neon-hydrogen-carbon-fable-agent-costs/buttons.webp "Only one of the buttons is wired to the bill.")

The pricier token wins when its price-per-call ratio is smaller than the other
model's extra calls and rounds. Hydrogen and Neon made about the same number of
calls, so the cheaper token won. Fable made a quarter of Carbon's, so the
pricier token won. Neon and Opus 5.5 landed in between: $1.25 against $1.28.

Try it. The explorer opens on Carbon. Move its calls per round down to 14, about
Fable's, and the bill drops to $1.85; set its failed reviews to Fable's 33% too
and it's $1.53, cheaper than Fable. Or leave the calls alone and double Carbon's
token price instead: $10.43. Calls matter more than tokens.

<StepVsRateExplorer />

### How many passed tasks does a $200 plan buy?

All the dollars above are API list prices, but agents like these usually run on
a $200-a-month plan. So I priced each plan's weekly quota in API-list dollars
and divided a month of it by each model's cost per passed task. Claude's quota
is the mean of four weeks that each hit the limit. Antigravity's is a
projection: 2.65 days used 38% of it, scaled to a full week, so its three counts
are projections too.

- **Hydrogen (medium)**, Google AI Ultra in Antigravity: 13,633 passed tasks a
  month.
- **Opus 5.5 (medium)**, Claude Ultra in Claude Code: 8,340.
- **Neon (medium)**, Google AI Ultra in Antigravity: 7,416.
- **Fable 5.2 (medium)**, Claude Ultra in Claude Code: 5,678.
- **Carbon (medium)**, Google AI Ultra in Antigravity: 1,779.
- **Astra (medium)**, ChatGPT Pro in Codex: 1,651 to at least 3,167. The lower
  figure uses a full week measured on GPT-6.2. The upper one is a lower bound:
  in a fresh week, GPT-6.3 spent $27.42 of list price and still showed under
  1.5% of the weekly quota used.

Compare the counts, not the per-task dollars. Each vendor sets its own list
prices and its own pool size, so Opus 5.5 costs a little more per task than Neon
at list price, yet buys more tasks for the same $200. The full plan comparison
is in
[Claude Code vs Antigravity vs Codex](/blog/claude-code-vs-antigravity-vs-codex).

## Why single-vendor LLM judges cheat even on anonymized diffs

I didn't trust one judge, so I made two blind. Each patch lost its file headers,
hashes and timestamps, the six were shuffled into Candidates A to F, and the
judges ran with no tools in an empty folder. They couldn't look anything up.

They still recognised the family. On the same blind diffs, Carbon High scored
every Gemini model higher than Fable High did, by 0.65, 0.63 and 0.40 out of 10.
Fable High scored Opus 5.5, Fable 5.2 and Astra higher, by 0.29, 0.63 and 0.65.
Mirror images.

![Carbon High's mean quality score minus Fable High's, out of 10, on the same blind diffs: Hydrogen +0.65, Neon +0.63, Carbon +0.40, Opus 5.5 −0.29, Fable 5.2 −0.63, Astra −0.65](/img/blog/neon-hydrogen-carbon-fable-agent-costs/judge-mirror.svg)

It shows in the verdicts too:

- **Neon vs Opus 5.5.** Carbon High preferred Neon on 6 tasks of 10. Fable High
  preferred Opus on 6 of 10.
- **First-round passes.** Fable High passed Opus 8 times in 10 and Astra 9
  times; Carbon High passed them 5 and 6 times. Carbon High passed Hydrogen and
  Neon 8 times each; Fable High 7.

To be fair to Fable High: its preference isn't "Claude", it's "not Gemini". It
liked Astra as much as its own family. "Cheat" is a strong word for a model that
doesn't know it does it. My guess, unproven, is that a model finds code written
the way it would write it easier to agree with, names or not.

The two judges agreed on 76.7% of first-round verdicts. That's only moderate
agreement once you take out what chance alone would give (Cohen's kappa 0.49).
And they cost $198.87 together, more than the six implementers' $128.18. Judging
code is not the cheap part.

![The Epic Handshake meme: two arms labelled "Carbon High" and "Fable High" clasp hands over "Picking a side on blind diffs"](/img/blog/neon-hydrogen-carbon-fable-agent-costs/handshake.webp "Both judges agree on one thing.")

### What this doesn't prove

Ten tasks is small. None of the head-to-head results in this post clears the
usual bar of p below 0.05; the closest is Fable High's 8 to 2 for Neon over
Hydrogen, at p = 0.11. Each model ran each task once, so I can't tell a model's
habit from one bad run. Everything ran at medium effort; Carbon at high effort
might behave differently. And the token counts come from each tool's own logs:
Codex's main output left out the $7.34 that Astra's own subagents spent, which I
recovered from Codex's session logs. Without them, Astra's ten tasks cost $17.81
instead of $25.15.

## What I changed in production the same day (and what I'm testing next)

The numbers came in on 15 December, and my agent setup got four changes the same
day.

1. I retired Carbon as an implementer. Carbon (medium) cost $5.21 per passed
   task, 4.2 times the $1.25 of Neon (medium), and the two judges combined
   scored it 5.65 out of 10 against Neon's 7.22. I read most of that gap as
   bloat: 299 changed lines per first-round patch on average, against
   Neon's 228. Neon stays as lead and reviewer.
2. Every model, not only Carbon, now gets anti-bloat rules: no wrapper with a
   single caller, no branch for a case nobody asked about, no option nobody
   asked for, no churn on lines the task doesn't touch. Before it opens a pull
   request, the agent re-reads its own git diff. That's the T10 brain above,
   turned into instructions. The rest of the rules are in
   [how I set up my AI coding agents](/blog/ai-coding-agent-setup).
3. The reviewer comes from another vendor whenever a second provider is signed
   in. Blind diffs didn't stop the judges: Carbon High scored every Gemini model
   higher than Fable High did (+0.65, +0.63, +0.40), and Fable High scored Opus
   5.5, Fable 5.2 and Astra higher (+0.29, +0.63, +0.65). On Neon against Opus
   5.5 they split 6 to 4 each, in opposite directions.
4. For one week, 15 to 22 December, the cheap models implement. Hydrogen
   (medium) runs in Antigravity, Sonnet 5.5 (medium) in Claude Code. Hydrogen's
   misses were edge cases a brief can name, like T07's nonce, so the leads, Neon
   and Opus 5.5, now write the edge cases, invariants, callers, side effects and
   the exact code to reuse into every brief. Hydrogen is measured against Neon
   and Sonnet 5.5 against Opus 5.5, in two separate tables that never mix. A
   trial model keeps its job if its all-in cost per merged PR is at most 0.80
   times its baseline's and its first-review pass rate is within 10 points.

![The Change My Mind meme: a man at a table with a sign reading "The reviewer comes from another vendor. Change my mind"](/img/blog/neon-hydrogen-carbon-fable-agent-costs/changemind.webp "My inbox is open. Bring blind diffs.")

On 22 December I'll know whether a better brief turns a cheap model into a good
one, or whether I paid a week of fix rounds to learn what the judges already
told me.
