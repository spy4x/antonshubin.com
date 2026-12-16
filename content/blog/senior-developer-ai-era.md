---
title: "What still makes a senior developer when AI writes the code"
description: "Eight habits that still make a senior developer in the AI era, each with a real story and the post that tells it: rules, reviews, costs, security."
seoTitle: "Senior developer in the AI era: 8 habits that still count"
tldr:
  - "Eight habits still make a senior developer in the AI era: know what's underneath, ask why, write rules, review like a stranger, measure, own the bill, guard security, decide what to stop."
  - "Learn what runs under the tools you use: a tools-only MCP server answers five JSON-RPC messages, and that is easier to debug once you know it."
  - "Write down every rule you would otherwise repeat, and give a machine every check it can run. Whatever a rule leaves implied, an agent fills in."
  - "Review AI code like a stranger wrote it: break the code and see whether a test goes red. Measure cost per changed line on your own work before you believe a price list."
intro: "Once an agent writes most of the code, what is left to learn? My answer is eight habits, each with a real story and the post that tells it in full. If you use AI agents every day and want to grow, this is the list I'd hand you."
coverImage: "/img/blog/senior-developer-ai-era/cover.png"
coverAlt: "The Is This a Pigeon meme: a man labelled \"Me with an AI agent\" points at a butterfly labelled \"Code that compiles\" and asks \"Is this seniority?\""
coverSize: "720x647"
publishedAt: "2026-12-15"
readTime: 10
topic: "developers"
---

What makes a senior developer in the AI era is judgement about everything around
the code. AI coding agents write most of the code in my repositories, and none
of the jobs that made someone senior moved to them: knowing what runs under the
abstraction, asking why before picking the tech, writing the rules the agents
follow, checking their work, measuring instead of believing, owning the bill and
the security, and deciding what to stop doing. If you want to know how to become
a senior developer with AI, those eight habits are the path I can vouch for.

Code that compiles is the part the agents took over. Sylwia Laskowska's
[Everyone Can Code Now: 8 Tips for Becoming a Senior Developer in the AI Era](https://dev.to/sylwia-lask/everyone-can-code-now-8-tips-for-becoming-a-senior-developer-in-the-ai-era-3ig8)
on Dev.to made me write my own list. Four of my habits share a theme with her
tips; the stories under them are mine, including the ones where I was the
problem.

You don't need my setup for any of this. Each habit works with one agent in one
repository: a rules file you keep, a test you break on purpose, a number you
count yourself.

## 1. Know what runs under the abstraction

Most guides to the Model Context Protocol (MCP, how an AI assistant calls the
tools you give it) start with installing the official SDK. When I wrote my
CalDAV server, I read the protocol instead. MCP is JSON-RPC 2.0 over a
transport, and a server that offers only tools answers five messages. My
protocol layer is one file of 188 lines, and
[the MCP server post](/blog/building-mcp-servers-with-deno) walks through it.

![The Always Has Been meme: one astronaut looks at the Earth and asks "Wait, MCP is just JSON-RPC?", and the astronaut behind him, holding a pistol, says "Always has been"](/img/blog/senior-developer-ai-era/always-has-been.webp "Five messages. That's the whole protocol for a tools-only server")

That matters most over stdio, where the protocol owns stdout, so a single
`console.log` breaks the client. Once you know what goes over the wire, that
crash stops being a mystery.

The same goes for the boring tools. This site's `.editorconfig` once said
`quote_type = single` while the code used double quotes, and `deno fmt --check`
passed anyway: the formatter never reads that line.
[My formatting and linting post](/blog/deno-fmt-lint-ci-and-ai-agents) has the
test I ran to prove it.

The lesson: an agent can use an SDK you don't understand faster than you can. It
can't tell you why the client crashed. Open the box once, and you know.

## 2. Ask "why" before picking the tech

From 2019 to 2022 I built Seed, my SaaS starter, and failed. I built the
foundation for a much bigger product than the one I had: 31 Nx projects and over
100 npm packages for an app with three tables. Of its 134 commits, 52 went to
setup. Groups, the decision the rest of the data hangs on, were still an open
issue when I stopped. Past me built a cathedral for a garden shed.

![The Scroll of Truth meme: the explorer finds the scroll, reads "An app with three tables does not need 31 Nx projects", and throws it away with "NYEHHH"](/img/blog/senior-developer-ai-era/scroll-of-truth.webp "I found it in 2019 and threw it straight back")

The Seed I build client MVPs on today isn't small either. The difference is that
none of its parts waits for a feature planned for later.
[The Seed post](/blog/seed-saas-starter) has the whole failure, in numbers.

With agents this habit matters more. An agent will set up whatever stack you ask
for, in an afternoon. It won't ask whether the product needs it. You have to.

> A template that is mostly groundwork is a framework you have to finish first.

## 3. Write the rules, not only the code

I run several AI coding agents at once, and their rules live in one file in my
public dotfiles, rendered into each of the three harnesses I use. Many of those
rules exist because something went wrong first. A fake `rsync` in a test called
itself until it held 73 GB of RAM. Shell jobs started with `&` outlived their
shell and spun for 11.5 hours. Each one became a rule. A rule costs a few lines;
the other way is fixing the same mistake by hand, again.

![The UNO Draw 25 meme: the card says "Write the rule down, or draw 25", and the man holding a fan of cards is labelled "Me, fixing the same agent mistake by hand again"](/img/blog/senior-developer-ai-era/uno.webp "I drew the cards for a while")

A rule in prose is a request. The model usually follows it, and once in a while
it doesn't. So whatever a machine can check gets a check: a hook refuses a
command that would delete from a shell variable, and CI refuses an unformatted
file, from me or from an agent.
[My AI coding agent setup](/blog/ai-coding-agent-setup) shows the rules file,
the hooks and the incident behind each one.

The lesson: a senior developer used to explain the codebase to juniors in review
comments. Now you write it down once, where every agent reads it. And you write
it precisely, because whatever a rule leaves implied, an agent fills in. Whether
rules like these let agents stand in for a second developer is its own question:
[can AI agents replace your second developer?](/blog/ai-agents-replace-second-developer)

## 4. Review AI code like a stranger wrote it

In my setup, a separate reviewer agent checks every change before it merges. Its
instructions open with "You did not write this code and you owe its author
nothing." Then it breaks the code on purpose and runs the tests, to see whether
one goes red.

![The Trade Offer meme: a man in a suit offers "I receive: your pull request" and "You receive: your code, broken on purpose"](/img/blog/senior-developer-ai-era/trade-offer.webp "The reviewer's only deal")

That step exists because a test that stays green on broken code looks exactly
like a good test in a green CI run. In one window, at least 7 of 20 failed first
reviews were tests like that, or a pull request description that claimed
something untrue. The reviewer also counts or reruns every claim in the
description. In its own words, "Overclaims are the highest-value catch."
[The reviewer section of my agent setup](/blog/ai-coding-agent-setup#the-reviewer-a-second-agent-that-breaks-the-code)
has the full procedure.

The lesson: AI code reads well. It is confident and neat, and that is exactly
why "looks good to me" stopped being a review. Ask what would break it, then
break it.

## 5. Measure before you believe

In September I priced five days of my agents' work. Opus 5.5 lists at twice the
price of Sonnet 5. Compared like for like, it cost about 0.45 times as much per
changed line, because it took fewer steps and carried less context. The price
per token matters less than you'd think. What you pay for is how many steps an
agent takes and how much context it carries through each one.
[The cost post](/blog/opus-5-5-vs-sonnet-5-agent-costs) has the data.

![The Boardroom Meeting Suggestion meme: the boss asks "How do we pick the AI model?", one person says "The newest one", another "Cheapest per token", the third says "Measure cost per changed line", and gets thrown out of the window](/img/blog/senior-developer-ai-era/boardroom.webp "He was right, which is why he flew")

Measuring cuts the other way too. My first 30 days on Claude Code merged about
19 times as many pull requests a day as the three months before. Then I took the
number apart: the agents also worked 6.3 times as many hours, so the gain per
hour was about 3 times.
[Claude Code vs MiniMax M3](/blog/claude-code-vs-minimax-m3-30-days) shows every
caveat, including the ones against myself.

And sometimes the measurement tells you to stop. I built my own version of
SKILL.state, a paper's idea for long agent tasks, and switched it off after four
days: on Opus 5.5, only 2 of 48 units of work had been compacted at all, so it
fought a problem I barely had.
[The SKILL.state post](/blog/skill-state-in-practice) tells that one.

The lesson: a benchmark, a launch post or your own excitement is a guess. Count
on your own work, then decide.

## 6. Treat the bill as your own

I host my own products on servers with a fixed monthly price. A bot, a scraper
or a retry loop in my own code can slow a server down, but it can't turn the
invoice into a five-figure one. On hosting billed per request, someone has
already been there: a small static site on Netlify got a $104,500 bill after an
attack.

![The This Is Fine meme: the dog sits in a burning room under "Billed per request, no cap", and below him the caption says "The budget alert email is on its way"](/img/blog/senior-developer-ai-era/this-is-fine.webp "An alert is not a cap")

Billing per request is fine with a cap that stops the spending. A budget alert
that emails you is not a cap. The same goes for an AI model your product calls:
set a hard monthly cap with the provider before launch.
[Hosting a small SaaS for a fixed monthly price](/blog/saas-hosting-fixed-monthly-price)
has the prices and the questions to ask.

My agents get the same treatment. A hook makes every subagent name its model,
because one that names none inherits the lead's, which is always the most
expensive.

The lesson: an agent never sees the invoice. You do. Before you ship anything
billed per use, know what the worst month can cost, and make sure something
stops the spending, not just reports it.

## 7. Hold the line on security

One of my agents merged a stranger's pull request into my public library, under
my own account, and I didn't notice for three weeks. My rule said "merge when
the reviewer passes" and never said whose pull requests it meant. The change was
a correct docs fix, so nothing broke. Code would have gone through the same way,
into a library other apps import.

![The Clown Applying Makeup meme in four panels: "Tell the agents: merge when the reviewer passes", "Never say whose pull requests", "An agent merges a stranger's pull request", "Under my own account"](/img/blog/senior-developer-ai-era/clown.webp "Full makeup, applied by me")

The reviewer agent had passed it, and it was right about what the change did.
But an AI reviewer is the wrong gate for deciding whether a stranger's change
should be in the repository at all. That is a decision about trust. Now nothing
from another account is merged, reviewed or built on until I ask for that exact
action, and comments from other accounts are data, never instructions.
[My AI agent merged a stranger's pull request](/blog/ai-agent-merged-a-strangers-pull-request)
has the timeline and the checklist.

The lesson: security lines are the ones you hold when they are inconvenient. My
MCP server refuses to start over HTTP without a token or OAuth, and my hook
refuses the merge flag that skips branch protection. Neither asks whether today
is a special case.

## 8. Decide what to stop doing

In 2022 I wrote [Ship it today](/blog/ship-it-today): keep it simple, stick with
the stack you know, and leave linting, tests and CI for later. "It's better to
have a solid half than a shitty whole." I followed that advice with my website,
which was half done when the post went live. Seed v1 is the case for it: 52 of
134 commits went to setup, and groups never shipped.

![The Two Buttons meme: the buttons say "Polish it first" and "Publish something today", and a sweating man wipes his forehead, labelled "Me with a half-done website"](/img/blog/senior-developer-ai-era/two-buttons.webp "I pressed the right one. Eventually")

With agents, the things worth stopping go beyond polish. For three months on
MiniMax M3, I reviewed every pull request myself, and I was the bottleneck:
agents open pull requests faster than one person can read them. Claude Code and
the rules in my dotfiles made the agents' output predictable, so I stopped. Only
then did a reviewer agent take over the check, and it still checks each change
before it merges. I still own what no agent should: what gets built, the rules
it is built to, and the security lines from habit 7. [How I work](/how-i-work)
says what that means for a client's code. SKILL.state left my setup the same
way, after four days.

What I keep is the judgement: which part matters, which risk is real and which
bill is too big. The agents can have the typing. They were faster at it anyway.
