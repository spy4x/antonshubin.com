---
title: "Can AI agents replace your second developer?"
description: "AI agents can replace a second developer's output and some review. Holiday cover, on-call and a second head they can't. What to set up, and the cost."
tldr:
  - "AI agents can replace part of what a second developer buys: more output and some review. They can't give you holiday cover, on-call or a second person who knows the system."
  - "Agents only work if your one developer sets up first: a rules file, tests, a separate reviewer agent, cost caps and one task per branch."
  - "Agents don't fix the bus factor: the knowledge still lives in one head. Written rules help a successor read the code, but a person still has to."
  - "Compare the agent subscription plus extra review hours with the hire's full monthly cost. Hire anyway when downtime or losing your one developer would hurt."
intro: "I run my own work with AI agents, and I still think some teams should hire. Agents can replace part of what a second developer buys, and this post sorts which part, what your one developer has to set up first, and what it costs next to a hire."
coverImage: "/img/blog/ai-agents-replace-second-developer/cover.png"
coverAlt: "The Is This a Pigeon meme: a man with glasses gestures at a yellow butterfly. Captions: \"The founder\" on the man, \"AI agents\" on the butterfly and \"Is this a second developer?\" along the bottom."
coverSize: "720x647"
publishedAt: "2026-12-16"
readTime: 7
topic: "founders"
catalogSlug: "cto-advisory-retainer"
---

AI agents can replace part of what a second developer buys, and not the rest.
They cover output (more features and fixes shipped) and some review. They don't
cover holiday and sick cover, being on call, a second person who knows the
system, or a second opinion from someone with something at stake. Which half
matters to you depends on why you wanted the hire.

I run several agents at once, so I'm biased towards them. This post is for a
small team whose only developer is overloaded, or a founder with one developer,
deciding whether the next hire can wait.

## What does a second developer actually buy you?

Five things, whatever the job ad says:

1. **More output.** Two people ship more than one.
2. **A reviewer.** Someone reads what the first developer wrote before your
   users do.
3. **Cover.** Holidays, sick days and the night the site goes down.
4. **A second head that knows the system.** If the first developer leaves, the
   product still has someone who can read it.
5. **A second opinion from someone who also has to live with the answer.**

Write down which one made you think of hiring. The rest of this post depends on
your answer.

## Which of those can AI agents cover today?

Here is my read, job by job:

| The job                                  | Can agents cover it? | What your one developer still does                                                   |
| ---------------------------------------- | -------------------- | ------------------------------------------------------------------------------------ |
| More output                              | Yes                  | Picks the tasks, writes them down clearly and keeps them small                       |
| A reviewer                               | Partly               | Decides whether a change is wanted at all. A reviewer agent only checks what it does |
| Holiday and sick cover                   | No                   | Stays reachable, or the product waits                                                |
| On-call                                  | No                   | Takes the call at night                                                              |
| A second person who knows the system     | No                   | Remains the only one who does (more in the bus factor section below)                 |
| A second opinion with something at stake | No                   | Asks a person. An agent loses nothing when it is wrong                               |

Output is the easy one. When I moved my agents to Claude Code and counted my
merged pull requests, the count went up a lot, and
[the post about it](/blog/claude-code-vs-minimax-m3-30-days) says much of that
jump is not the model alone: my agents also worked many more hours, and I
changed how I work. Volume is not value either, which is why that post also
counts released versions.

Review is the half-yes. A reviewer agent that did not write the code can read
every change, run the tests and break the code on purpose to see whether a test
notices. It can't tell you the product is going the wrong way.

## What must your one developer set up first?

Agents don't arrive ready. Your developer builds these first, and I'd skip none
of the five:

- **A written rules file.** What agents may do, what they never do, how your
  team names things, tests and deploys. Agents read it at the start of every
  task. Mine lives in one place and is rendered into each tool I use; the
  [setup post](/blog/ai-coding-agent-setup) shows how.
- **A test suite.** Without tests, an agent's "done" is a claim. With them, the
  reviewer can break the code and check that a test goes red.
- **A separate reviewer agent.** In my setup nothing merges until a reviewer
  agent passes it, and that agent never wrote the code. The
  [setup post](/blog/ai-coding-agent-setup) has its definition.
- **Cost caps.** My rule: at 90% of the five-hour usage limit, no new agent
  starts, because a limit that hits halfway through a review throws that review
  away. On a pay-per-use API, set a spending limit instead.
- **One task per branch, in its own worktree.** Two agents in one folder corrupt
  each other's work.

![The Drake meme in two panels. Drake turns away from "Give agents a prompt and hope" and points approvingly at "Rules file, tests, a separate reviewer"](/img/blog/ai-agents-replace-second-developer/setup-rules.webp "Prompt and hope is not a process")

What the agents cost is small next to a salary. Claude Code is included in
Claude's Pro, Max and Ultra plans. On [Anthropic's pricing page][pricing],
checked on 16 December 2026, Pro is $20 a month billed monthly ($17 a month
billed annually), Max is $100 a month and Ultra is $200 a month. What you pay in
practice depends on how much the agents work: in
[my cost measurement](/blog/opus-5-5-vs-sonnet-5-agent-costs), in agent work you
pay for steps and context, not tokens, so the cheaper model per token isn't
always the cheaper one.

The catch is that this setup is work, and your one developer does it, in the
same weeks they are already overloaded. I run my setup this way, and
[how I work](/how-i-work) describes it. Budget the time before you count the
savings.

## What goes wrong when nobody is watching?

Agents do what you wrote, not what you meant. I told my agents to merge once the
reviewer passed. I meant their own pull requests, and the rule never said whose.
Then an agent merged a stranger's pull request into my public library, under my
account. It was a correct docs fix, so nothing broke. I found it three weeks
later, and the full story is in
[the scars post](/blog/ai-agent-merged-a-strangers-pull-request).

![The Woman Yelling at Cat meme. The woman: "Why did the agent merge a stranger's pull request?!" The cat: "You said merge when the reviewer passes"](/img/blog/ai-agents-replace-second-developer/merged-stranger.webp "The cat is technically correct")

A human colleague would likely have asked who this stranger was. An agent
follows the sentence you gave it. So a second developer who reads over the first
one's shoulder catches a different kind of mistake than a reviewer agent does:
the kind where the instruction itself was the bug.

## Do AI agents fix the bus factor?

No. The bus factor is how many people would have to disappear before nobody can
maintain the system. With one developer it is one, and agents don't change that:
the knowledge still lives in one head. Agents also write code faster than a
person can learn it, so the pile that one head must understand grows quicker.

What helps is the written part. A rules file and tests let a successor read the
system faster. A person still has to do the reading, and that person has to
exist. If the successor is a hire, I wrote about
[how to hire a developer to take over an AI-built app](/blog/hire-developer-take-over-ai-built-app)
without getting burned.

![The Hide the Pain Harold meme: an older man smiles stiffly over a laptop. Captions: "The agents write the code" and "Only one person knows how it works"](/img/blog/ai-agents-replace-second-developer/bus-factor.webp "Tomorrow is someone else's problem")

## What does it cost next to a hire?

I won't put salary numbers here, because yours are not mine. Use a formula and
your own numbers.

**Agents:** agent subscription + (extra review hours × your developer's hourly
cost), every month.

**Hire:** the hire's full monthly cost.

| Term                         | What goes in it                                                                                                                           |
| ---------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| Agent subscription           | The plan or plans, per month, from the pricing page above                                                                                 |
| Extra review hours           | Hours per month your developer spends reading what agents wrote and tending the setup                                                     |
| Your developer's hourly cost | What one hour of their time costs you, all in                                                                                             |
| The hire's full monthly cost | Pay, taxes and benefits, equipment, the cost of finding them spread over the months they stay, and your developer's hours to onboard them |

The term people forget is extra review hours. It is also the one that decides.
If your developer is already full, those hours come out of evenings, and an
evening is a cost even when nobody invoices it.

Two more things the formula can't show. The agent side has a one-off cost: the
hours spent on the setup above. And the agent side buys no cover and no second
head, so compare what each side buys, not only the monthly total. I thought
about building a calculator for this. It would be a lot of code for one
multiplication and one addition.

## So: hire, or set up agents first?

Hire anyway when:

- Downtime costs you money and nobody can cover your developer's holiday or a
  night outage.
- Your one developer is about to leave, or is burning out.
- You need a second opinion from someone who shares the consequences.
- Your developer won't do the setup, or has no time for it. Agents without it
  produce changes nobody can trust.

Set up agents first when what you lack is output on well-understood work, you
can live with a slow response to an outage, and the hire is months away anyway.
The setup is not wasted if you hire later: a rules file and tests are the first
things a new hire needs.

If you are not sure you need any developer yet, that is a different question,
and [I answered it separately](/blog/do-you-need-a-developer-ai-app).

Agents never ask for a holiday. They also never cover yours.

[pricing]: https://claude.com/pricing
