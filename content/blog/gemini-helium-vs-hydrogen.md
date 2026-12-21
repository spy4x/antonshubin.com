---
title: "Gemini Helium vs Hydrogen on 10 real GitHub issues: faster, cheaper, one bad guess"
seoTitle: "Gemini Helium vs Hydrogen: a coding benchmark on 10 issues"
description: "Gemini Helium beat Hydrogen 15 votes to 5 on ten real GitHub issues: 36.6% less time and 15.3% less cost, but it lost both security tasks."
tldr:
  - "On ten real GitHub issues at medium effort, two blind judges from outside Google preferred Helium's patches to Hydrogen's 15 votes to 5."
  - "Helium took 36.6% less time and cost 15.3% less at the same token price. That's real, and smaller than Google's launch numbers."
  - "Hydrogen won both security tasks. On one, Helium guessed that a gh flag takes a value and opened a way past a secret scan."
  - "Helium is now my default implementer in Antigravity. Security work stays on reviewer-tier models, and implementers must check flags against --help."
intro: "Google launched Gemini Helium on 18 December, so the same day I gave it and Gemini 4 Hydrogen ten open issues from my repositories and had two blind judges from other vendors grade the patches. Helium won 15 votes to 5, finished sooner and cost less, and lost both security tasks."
publishedAt: "2026-12-19"
readTime: 9
coverImage: "/img/blog/gemini-helium-vs-hydrogen/cover.png"
coverAlt: "An illustration of two balloons under the score \"Helium 15 : 5 Hydrogen\": the blue Helium balloon floats higher than the orange Hydrogen one and trails a banner reading \"--remove-milestone takes a value, right?\"."
coverSize: "720x302"
topic: "ai-mcp"
catalogSlug: "cto-advisory-retainer"
---

If your coding agents run on Gemini 4 Hydrogen, Gemini Helium is the faster,
cheaper swap at medium effort, except for security work. On ten real GitHub
issues, two blind judges from outside Google preferred Helium's patches 15 votes
to 5, and Helium needed 36.6% less time and 15.3% less money, with both models
at the same token price. It lost both security tasks, and on one of them it
guessed how a `gh` flag works and guessed wrong.

## What did Google claim, and what did I test?

Google announced Helium on 18 December 2026. Its
[launch post](https://blog.google/innovation-and-ai/models-and-research/gemini-models/introducing-gemini-helium/)
says that at the default thinking setting "it matches Hydrogen's top
intelligence score while using over 40% fewer output tokens". In Google's
internal live coding tests, "it lowers estimated costs by 20% to 30% at medium
thinking and completes coding turns up to two times faster at xhigh", and "it
also reduces repeat file reads by 54%".

The same day,
[Artificial Analysis](https://artificialanalysis.ai/articles/gemini-helium)
found the catch: "Hydrogen had one of the lowest hallucination rates on
AA-Omniscience at 8%. Helium (xhigh) more than doubles that to 18%". A model
that guesses more is a bigger risk in a security check.

Those are Google's tasks and a knowledge quiz. I wanted my own repositories, so
that evening (UTC) I gave both models ten open issues from nine of my
repositories, at medium effort, through
[Antigravity](/blog/claude-code-vs-antigravity-vs-codex) 1.6.0:

- Each run started from an offline copy of the repository with the same brief,
  byte for byte, and 20 minutes per round.
- A patch had to pass the repository's own check, and its new tests had to fail
  when I reverted the production change.
- Two judges graded every round: Claude Opus 5.5 and GPT-6.3 Astra, both at high
  effort. A patch passed only when both said so; otherwise the model got another
  round, up to three.
- Both judges then compared the two first-round patches side by side, with file
  headers and hashes stripped and the names replaced by Candidate A and B.

No judge came from Google. In my
[last benchmark](/blog/neon-hydrogen-carbon-fable-agent-costs), a Gemini judge
scored every Gemini model higher than a Claude judge did on the same blind
diffs, so this time Google's models only took the exam.

![A flow diagram titled "How each task ran": the same brief and an offline repository copy go to Helium and Hydrogen at medium effort; checks must be green and new tests must fail without the fix, up to 3 rounds; names are stripped to Candidate A and B; Claude Opus 5.5 High and GPT-6.3 Astra High judge. Underneath: "Judges from Google on the jury: 0"](/img/blog/gemini-helium-vs-hydrogen/method.svg "Last time a Gemini judge liked Gemini. This time it stayed home.")

Costs are API prices for every token: $1.50 per million input tokens, $7.50 per
million output and $0.075 per million cached reads, the same for both models.

## Which model won the ten tasks, Helium or Hydrogen?

Helium won seven tasks with both judges, split one and lost two. Ten tasks and
one run each make this a strong hint, not proof: a sign test gives p = 0.18. The
full list of limits is near the end.

Here is every task. Cost and time count all rounds; the last column is each
judge's pick when it compared the two first-round patches. Cost and seconds show
Helium first, then Hydrogen.

| Task | Issue                                                                            | What it fixes                        | Cost              | Seconds           | Pick: Opus / Astra  |
| ---- | -------------------------------------------------------------------------------- | ------------------------------------ | ----------------- | ----------------- | ------------------- |
| T1   | [rostok#687](https://github.com/spy4x/rostok/issues/687)                         | Deploy copies secrets to servers     | $0.30 / $0.39     | 153 / 191         | Hydrogen / Hydrogen |
| T2   | [caldav-tasks-web#189](https://github.com/spy4x/caldav-tasks-web/issues/189)     | Offline writes skip conflict checks  | $0.35 / $0.32     | 184 / 177         | Helium / Helium     |
| T3   | [dotfiles#567](https://github.com/spy4x/dotfiles/issues/567)                     | Shell guard and `gh` secret scan     | $1.11 / $1.48     | 980 / 1,779       | Hydrogen / Hydrogen |
| T4   | [preact-components#2132](https://github.com/spy4x/preact-components/issues/2132) | Bundle size: no work at load         | $1.15 / $1.25     | 815 / 1,449       | Helium / Helium     |
| T5   | [caldav-tasks-web#191](https://github.com/spy4x/caldav-tasks-web/issues/191)     | Conflict dialog traps the user       | $0.81 / $1.16     | 565 / 1,399       | Helium / Helium     |
| T6   | [seed#1874](https://github.com/spy4x/seed/issues/1874)                           | Admin billing acts on wrong customer | $0.55 / $0.49     | 525 / 581         | Helium / Helium     |
| T7   | [mig#174](https://github.com/spy4x/mig/issues/174)                               | Save to disk before memory           | $0.69 / $0.67     | 325 / 312         | Helium / Helium     |
| T8   | [ts-libs#1299](https://github.com/spy4x/ts-libs/issues/1299)                     | Shared retry helper refactor         | $0.36 / $0.50     | 374 / 410         | Hydrogen / Helium   |
| T9   | A backend job queue in a private project                                         | Backend queue throughput             | $0.41 / $0.46     | 187 / 193         | Helium / Helium     |
| T10  | [caldav-mcp#98](https://github.com/spy4x/caldav-mcp/issues/98)                   | Recurring events in range checks     | $0.19 / $0.27     | 74 / 101          | Helium / Helium     |
|      | **Total**                                                                        |                                      | **$5.92 / $6.99** | **4,180 / 6,593** | **15 / 5 votes**    |

The judges agreed on the winner of nine tasks of ten. Averaged over both, they
scored Helium 8.27 out of 10 and Hydrogen 7.92, and they named 34 wrong
behaviours in Helium's first patches against 46 in Hydrogen's.

On the strict bar, they were even: by its last round, each model had a patch
both judges passed on 7 tasks of 10. Helium's checks were green in all 19 of its
rounds. Hydrogen's were green in 19 of 20; the one red was T4's third round,
where the check ran out of time.

## Did Helium match Google's launch numbers?

Helium's gains point the same way as Google's launch numbers, but every total I
measured is smaller. Google also measured different things: its token figure is
at the default thinking setting and its speed figure at xhigh, while I ran
medium.

![A bar chart titled "Google's launch numbers vs my ten tasks": how much less Helium used than Hydrogen, all rounds: output tokens, Google over 40%, me 27.7%; repeat file reads, Google 54%, me 30.0%; cost, Google 20% to 30%, me 15.3%; time, Google up to 2x faster, me 36.6% less time, 1.58x](/img/blog/gemini-helium-vs-hydrogen/claims-vs-measured.svg "Same direction as the launch post, at a medium-effort discount.")

- **Output tokens.** 27.7% fewer over all rounds, 196,030 against 271,074. In
  the first round Helium wrote fewer on all ten tasks; over all rounds on nine,
  because on T7 Helium's second round wrote 2.3 times as many output tokens as
  Hydrogen's, 6,639 against 2,884.
- **Repeat file reads.** 30.0% fewer, 42 against 60: reading the same file again
  later in the same run.
- **Cost.** 15.3% less, $0.59 a task against $0.70. The first round alone was
  only 9.0% cheaper. Fewer output tokens did not always mean a smaller bill:
  Hydrogen was cheaper on T2, T6 and T7.
- **Time.** 69.7 minutes against 109.9, so 1.58 times as fast. Helium finished
  sooner on eight tasks of ten.

![A bar chart titled "Time per task, all rounds": the seconds each model ran, summed over its rounds, Helium then Hydrogen: T1 153 and 191, T2 184 and 177, T3 980 and 1779, T4 815 and 1449, T5 565 and 1399, T6 525 and 581, T7 325 and 312, T8 374 and 410, T9 187 and 193, T10 74 and 101](/img/blog/gemini-helium-vs-hydrogen/time-per-task.svg "Most of the saved time is three long tasks.")

Most of that time came from three tasks where Hydrogen ran long: T3, T4 and T5.

## Where did Helium pull ahead?

T5 is the clearest case. A conflict dialog in my
[CalDAV tasks app](https://github.com/spy4x/caldav-tasks-web/issues/191) had
three bugs: a failed "Keep mine" trapped the user in it, the busy state was not
wired, and a second conflict kept stale server data. Both models fixed all
three. Both judges preferred Helium's fix for the second conflict: it carried
the fresh server copy through one new result type and left the commit function
alone, while Hydrogen made that function async and patched the old state
afterwards. Helium's first patch was also smaller, 99 added lines against 123.

Both judges passed Helium in round 2 and Hydrogen in round 3. Over all rounds
Helium wrote 57.0% fewer output tokens on T5 and finished 2.48 times as fast.

T4 was a bundle-size fix in my
[component library](https://github.com/spy4x/preact-components/issues/2132): no
class-merging calls when a module loads. The production changes were the same in
both patches. The tests weren't: Helium added one fixture per changed module, so
a failure names the module that brought the merge code back, and both judges
liked that better. Hydrogen's third round timed out in the check.

The backend tasks went the same way, by smaller margins. On T10,
[recurring calendar events](https://github.com/spy4x/caldav-mcp/issues/98), both
models passed in one round, and Helium did it for $0.19 against $0.27.

## Where did Hydrogen win?

Hydrogen won both security tasks, T1 and T3.

On T1, [rostok#687](https://github.com/spy4x/rostok/issues/687), a deploy tool
copied secret files to servers. The issue asked that a full deploy also delete
copies already sitting on a server. The Opus judge found Helium's production
code a little cleaner, but its test only checked that `rsync` got the `--delete`
flag. Its fake `rsync` ignored that flag, so nothing proved a stale secret was
gone. Hydrogen taught its fake `rsync` to delete, put stale secret files on the
fake server, and checked they disappeared. Both judges picked Hydrogen.

On T3, [dotfiles#567](https://github.com/spy4x/dotfiles/issues/567), the task
was a wrapper around `gh` that scans a body file for secrets before it is
posted. The wrapper has to know which flags take a value, so it can skip the
value and still find `-F <file>`. Helium listed `--remove-milestone` as a flag
with a value. It takes none.

![A figure titled "One guessed flag, one unscanned file": the command gh issue edit 1 --remove-milestone -F .env, read two ways: gh reads --remove-milestone as taking no value and -F .env as the body file; Helium's guard read --remove-milestone -F as a flag and its value, and .env as just a word. Result: .env is posted, and the secret scan never reads it.](/img/blog/gemini-helium-vs-hydrogen/guessed-flag.svg "One confident guess, one way past the secret scan.")

The Opus judge put it plainly: "`--remove-milestone -F .env` posts .env without
the scan reading it". Helium's patch also had a test that proved nothing: a
`cd /tmp && rm -rf .` case the old check already refused because of the literal
`.`.

It's tempting to file this under Artificial Analysis's 18%. One task can't show
that. Both models' patches also treated `--comment` as taking a value, the same
kind of hole. And in the runs behind my 15 December post, on this same issue,
[Hydrogen's first patch made the very same `--remove-milestone` guess](/blog/neon-hydrogen-carbon-fable-agent-costs).
So both Gemini models guess CLI flags from memory, and the guard belongs on
every model.

## What does this not show?

- **Ten tasks.** The sign test's p = 0.18 is well above the usual 0.05.
- **One run each.** I can't tell a model's habit from one bad run.
- **Medium effort only.** Google's speed claim is for xhigh, and Artificial
  Analysis's 18% is for xhigh too. I measured neither.
- **The judges are strict in odd places.** Astra passed neither model on T3, T4
  and T9 in any round. On T9 it asked for proof from a deployed system, which an
  offline run can't produce.
- **The tokens come from Antigravity's own logs.** I priced them; I didn't see
  an invoice.

## What I changed in my own setup

The numbers came in on 19 December, and that day I changed two things and kept
one. This is the same loop I set up for teams in my
[AI development workflow](/catalog/cto-advisory-retainer#ai-development-workflow):
measure on real issues, then change the rule.

1. **Helium is the default implementer in Antigravity.** One catch: in
   Antigravity 1.6.0, an agent file that asks for `flash` still gets a Hydrogen
   model, so my leads now name Gemini Helium (Medium) on every implementer call.
2. **Security work stays on reviewer-tier models**, Neon or Opus 5.5: Helium won
   neither security task, and Hydrogen made the same flag guess in the runs
   behind my 15 December post. So do my shared component library and articles
   like this one.
3. **Implementers must check every CLI flag and library API against `--help` or
   the installed source** before they use it. That is T3, turned into a rule.

Claude Code didn't change: its Sonnet 5.5 trial runs until 22 December as
planned.

![A table titled "Who writes the code now": Antigravity's default implementer changes from Hydrogen, crossed out, to Helium; security, the shared UI library and articles stay on reviewer-tier models; Claude Code keeps its Sonnet 5.5 trial; and a new rule for implementers: check every CLI flag and library API against --help or the source](/img/blog/gemini-helium-vs-hydrogen/setup-change.svg "The cheapest security tool I own is --help.")

Helium writes less, reads less and finishes sooner. Like Hydrogen, it still
doesn't read `--help` on its own. Now a rule makes it.
