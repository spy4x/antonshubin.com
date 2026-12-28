---
title: "Meeting duration across daylight saving time"
coverImage: "/img/blog/meeting-duration-across-daylight-saving-time/cover.png"
coverAlt: "A cheerful alarm clock at 01:30 looks exhausted at 03:30, with an arrow marked ‘60 min’ between them."
coverSize: "720x302"
publishedAt: "2026-12-28"
readTime: 3
topic: "developers"
relatedTool: mig
description: "Calculate meeting duration across daylight saving time with UTC instants, two worked Berlin examples and an overlap check you can test."
intro: "I can book an hour with you from 01:30 to 03:30 in Berlin. On another Sunday I can fit a 90-minute meeting between 02:00 and 02:30."
tldr:
  - "Convert the start and end to UTC with the offset valid at each moment, then subtract. Subtracting local times can give you the wrong duration."
  - "Store the length in elapsed minutes and treat the end as exclusive, so a new meeting can start the moment the old one ends."
---

To calculate meeting duration across daylight saving time, convert the start and
the end to UTC, using the offset in force at each moment, then subtract. To find
the end of a meeting with a fixed length, add its elapsed minutes to the UTC
start and convert the result back to local time.

```ts
const start = Date.parse("2027-03-28T01:30+01:00")
const end = Date.parse("2027-03-28T03:30+02:00")

const minutes = (end - start) / 60_000 // 60
```

The clock on the wall says two hours passed. The person in the meeting may
agree, but it was 60 minutes.

I build [mig](/tools/mig), a small self-hosted meeting scheduler, so twice a
year a government gets to review my arithmetic. The
[mig overview](/blog/mig-tiny-self-hosted-scheduler) covers the rest of the
tool. Even if we're both in Berlin, we can still disagree about whether 03:00 is
free.

## 1. What happens in spring?

On 28 March 2027, Berlin jumps from 02:00 to 03:00 at 01:00 UTC. Take a
60-minute booking that starts at 01:30.

That's 00:30 UTC while Berlin is on UTC+01:00. Half an hour later it's 03:00 in
Berlin (UTC+02:00). We finish at 01:30 UTC, or 03:30 in Berlin.

![A 02:30 ticket falls through the gap between 01:59 and 03:00.](/img/blog/meeting-duration-across-daylight-saving-time/gap.svg "Good luck joining the 02:30 call.")

At 03:00 the booking still has 30 minutes left, so the slot is taken. If you add
60 minutes to the wall clock instead, you get 02:30. Compare that nonexistent
02:30 directly with 03:00 and the slot looks free. Now you have two meetings and
one of you.

No time from 02:00 through 02:59 exists that day. mig
[skips those missing starts](https://github.com/spy4x/mig/blob/d9676dfa6ea46de48f060fdbfd055cb3de5a1eea/lib/availability.test.ts#L287-L295).

**[Use these two cases in your scheduler's regression tests](https://github.com/spy4x/mig/blob/d9676dfa6ea46de48f060fdbfd055cb3de5a1eea/lib/availability.test.ts#L450-L478).**

## 2. What happens in autumn?

On 31 October 2027, Berlin goes from 03:00 back to 02:00, again at 01:00 UTC.
Every minute from 02:00 through 02:59 happens twice. Take a 90-minute booking
that starts at the first 02:00.

The first 02:00 (UTC+02:00) is midnight UTC. An hour later, at 01:00 UTC, it's
02:00 in Berlin again (UTC+01:00). We finish at the second 02:30, or 01:30 UTC.

This time 03:00 is free. It falls at 02:00 UTC, and the booking ended 30 minutes
earlier. Wall-clock math would put the end at 03:30 and hide a start you could
have offered.

<MeetingTimeline />

A local time of 02:00 is ambiguous on this date, so your code needs a rule for
it. mig
[selects the first one](https://github.com/spy4x/mig/blob/d9676dfa6ea46de48f060fdbfd055cb3de5a1eea/lib/invite.test.ts#L487-L507).
Whichever you pick, keep the offset or the UTC instant with the booking. "02:00
in Berlin" alone can't tell you which hour you meant.

## 3. How do you check for an overlap?

Once you have the start and end of each meeting in UTC, daylight saving time is
out of the picture. Treat each meeting as a half-open interval, which includes
its start and excludes its end. Two meetings overlap when each one starts before
the other ends.

This is
[the check in mig](https://github.com/spy4x/mig/blob/d9676dfa6ea46de48f060fdbfd055cb3de5a1eea/lib/availability.ts#L347-L357),
where `held` is the start of an existing booking in milliseconds.

```ts
return held < endMs && startMs < held + (b.durationMin ?? slotMin) * 60_000
```

1. `held < endMs` asks whether the existing booking starts before the new slot
   ends.
2. `startMs < held + …` asks whether the new slot starts before the existing
   booking ends.
3. `b.durationMin ?? slotMin` uses the booked length in minutes, falling back to
   the slot length if the booking has no duration.

[#181](https://github.com/spy4x/mig/pull/181) and
[#189](https://github.com/spy4x/mig/pull/189) were merged after v2.2.2, so that
release doesn't include them. Whether a meeting can run past closing time is a
separate question, still open in
[#204](https://github.com/spy4x/mig/issues/204).

![Two bookings meet at 03:30, where one ends and the other starts.](/img/blog/meeting-duration-across-daylight-saving-time/boundary.svg "Exactly enough time to switch tabs.")

Try 03:30 in the March test. It's free because the previous booking ends at that
exact moment. Change either `<` to `<=` and you lose one side of your
back-to-back meetings. Some people would call that a feature.
