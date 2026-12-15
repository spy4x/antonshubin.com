---
title: "Neon vs Hydrogen, Carbon vs Fable 5.2: when a 2x pricier model costs 2.8x less (and when it doesn't)"
seoTitle: "When a 2x pricier coding model costs 2.8x less"
description: "Claude Fable 5.2's tokens cost twice Gemini 4 Carbon's, yet its bill on ten real issues was 2.8x lower. Inside Gemini 4, the cheap model just stayed cheap."
tldr:
  - "Fable 5.2 lists at twice Carbon's token price, yet cost 2.77 times less on ten real issues: $18.81 against $52.14, because it made about a quarter of the calls."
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
three rounds.

| Task | Issue                                                                        | What it asks for                                                  |
| ---- | ---------------------------------------------------------------------------- | ----------------------------------------------------------------- |
| T01  | [caldav-tasks-web#193](https://github.com/spy4x/caldav-tasks-web/issues/193) | Keep a repeat rule's end date the right value type                |
| T02  | [mig#179](https://github.com/spy4x/mig/issues/179)                           | Form validation and a rate-limit quota, with Windows line endings |
| T03  | [mig#178](https://github.com/spy4x/mig/issues/178)                           | A race between two slot fetches in the booking flow               |
| T04  | [caldav-mcp#98](https://github.com/spy4x/caldav-mcp/issues/98)               | Recurring-event overrides and floating excluded dates             |
| T05  | [caldav-tasks-web#192](https://github.com/spy4x/caldav-tasks-web/issues/192) | Reject years that aren't four digits                              |
| T06  | [rostok#693](https://github.com/spy4x/rostok/issues/693)                     | Offline status counts files the backup never copies               |
| T07  | [antonshubin.com#781](https://github.com/spy4x/antonshubin.com/issues/781)   | Security headers on the /500 page                                 |
| T08  | [antonshubin.com#784](https://github.com/spy4x/antonshubin.com/issues/784)   | Escaping and links in the blog                                    |
| T09  | [dotfiles#565](https://github.com/spy4x/dotfiles/issues/565)                 | A pull-request script run on the default branch                   |
| T10  | [dotfiles#567](https://github.com/spy4x/dotfiles/issues/567)                 | A rules check that tracks `cd` and flag values in a `gh` wrapper  |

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
ten tasks is a hint, not proof (sign test p = 0.18). In a second panel of five
models, without Astra, both judges preferred Neon 8 to 2 (combined 8 to 1 with
one tie, p = 0.039).

The clearest example is T07: add security headers to the /500 error page.
Hydrogen's first patch cost $0.67, its tests were green, and Carbon High passed
it. Fable High didn't, and in the side-by-side ranking both judges named the
same gap: the page's Content Security Policy had no render nonce. Hydrogen's
test checked `default-src` and `frame-ancestors`, so it had no reason to go red.
A second round fixed it, for $1.11 in total.

![The This Is Fine meme: the dog sits in a burning room under "Checks: green" and "Hydrogen's patch", then says "This is fine" next to "/500 CSP: no nonce"](/img/blog/neon-hydrogen-carbon-fable-agent-costs/fine.webp "Green checks test what the test author thought of.")

So Hydrogen is a real trade, not a trap: half the bill, and a reviewer who has
to read the edge cases for it.

## Carbon vs Fable 5.2: 2x pricier tokens, 3.6x fewer calls, 2.8x lower bill

Fable 5.2 costs $8 per million input tokens and $40 per million output; Carbon
costs $4 and $20. Here is what that bought, over ten tasks:

- **Calls.** Fable's median first round took 12.5 calls, Carbon's 45.5: 3.6
  times as many.
- **Context.** Carbon's median run peaked at 194,042 tokens of prompt, Fable's
  at 64,135. Every extra call re-reads a bigger pile.
- **Time.** 866 seconds per round for Carbon on average, 405 for Fable.
- **Rounds.** Carbon broke its own checks on 4 of 10 tasks and needed 18 rounds
  in total; Fable needed 15.
- **Bill.** $52.14 against $18.81. Fable was cheaper on 10 tasks of 10.

And for all that, the judges couldn't separate them on quality: 5 to 5 under
Carbon High, 4 to 6 under Fable High (combined p = 1). Same code, 2.77 times the
money.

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
compare the work and not the price list, the last column prices every model at
the same neutral rate: $4 per million input tokens and cache writes, $0.20 for
cached reads, $20 for output.

| Model     | Fresh input | Cache write | Cached read |  Output | Neutral cost |
| --------- | ----------: | ----------: | ----------: | ------: | -----------: |
| Hydrogen  |   1,889,377 |           0 |  21,035,730 | 203,880 |       $15.84 |
| Neon      |   1,347,659 |           0 |  22,889,481 | 214,656 |       $14.26 |
| Carbon    |   2,929,635 |           0 |  59,659,664 | 635,182 |       $36.35 |
| Opus 5.5  |         544 |     704,343 |  12,892,274 |  80,210 |        $7.00 |
| Fable 5.2 |         268 |     565,920 |   7,626,810 |  56,279 |        $4.92 |
| Astra     |   1,154,120 |           0 |  22,631,025 |  68,330 |       $10.51 |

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
And they cost $198.87 together, more than the six implementers' $128.17. Judging
code is not the cheap part.

![The Epic Handshake meme: two arms labelled "Carbon High" and "Fable High" clasp hands over "Grading its own family up on blind diffs"](/img/blog/neon-hydrogen-carbon-fable-agent-costs/handshake.webp "Both judges agree on one thing.")

### What this doesn't prove

Ten tasks is small. Of all the head-to-head results in this post, only one
clears the usual bar (Neon over Hydrogen, p = 0.039, in the panel without
Astra); the rest are 0.18 and above. Each model ran each task once, so I can't
tell a model's habit from one bad run. Everything ran at medium effort; Carbon
at high effort might behave differently. And the token counts come from each
tool's own logs: Codex's main output left out the $7.34 that Astra's own
subagents spent, which I recovered from Codex's session logs. Without them,
Astra's ten tasks cost $17.81 instead of $25.15.

## My updated model routing table

| Role                                 | Model                                      | Why                                                                                        |
| ------------------------------------ | ------------------------------------------ | ------------------------------------------------------------------------------------------ |
| Implementer                          | Opus 5.5, or Neon when Gemini has the room | Tied on cost ($1.28 and $1.25 per task) and on blind wins (5 to 5)                         |
| Implementer, small well-tested fixes | Hydrogen                                   | Half Neon's bill; its misses are edge cases, so only where tests and a reviewer cover them |
| Orchestrator                         | Opus 5.5, unchanged                        | This run didn't test orchestration                                                         |
| Reviewer                             | A different vendor from the implementer    | Each judge graded its own family up, even blind                                            |

Carbon at medium effort is off the list: 4.2 times Neon's bill, and the lowest
quality score of the six from both judges. Which of the two implementers runs on
a given day depends more on which subscription has quota left than on these
numbers.

![The Change My Mind meme: a man at a table with a sign reading "The reviewer comes from another vendor. Change my mind"](/img/blog/neon-hydrogen-carbon-fable-agent-costs/changemind.webp "Comments are open. Bring blind diffs.")

The lesson from September holds, with one addition: you pay for steps and
context, not tokens, and you can't let the same vendor grade its own homework.
My whole agent setup, with the rules behind this table, is in
[how I set up my AI coding agents](/blog/ai-coding-agent-setup).

Choosing between an AI subscription and hiring a developer for your product? I
wrote down
[when a subscription is enough, and what I add on top](/why-not-just-ai).
