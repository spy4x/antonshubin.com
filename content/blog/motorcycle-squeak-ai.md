---
title: "I asked AI about a motorcycle squeak. It counted wheel turns"
description: "My motorcycle squeak sounded irregular. Codex tracked the tyre valve in my video and found the rear wheel in almost the same position each time."
tldr:
  - "The gaps between five clear squeaks were about 3, 4, 4 and 7 wheel turns. Codex counted the turns in the blurry video I’d told it to skip."
  - "One stiff chain link would come back to the same spot every 2.85 turns. That made it a poor fit for the two gaps of four."
  - "My mechanic added a small spring at the rear caliper and lubricated a few joints. Five quiet days so far. I can’t say which change helped."
intro: "I told Codex it could skip the video and just listen to my motorcycle. The blurry wheel turned out to be the most useful part."
coverImage: "/img/blog/motorcycle-squeak-ai/cover.png"
coverAlt: "An orange line connects the valve on a motorcycle’s rear wheel to two bursts of sound."
coverSize: "720x302"
publishedAt: "2026-12-26"
readTime: 5
topic: "ai-mcp"
---

I asked Codex to listen to a motorcycle squeak. I told it to watch the first
five seconds of the video if it wanted to see where I'd put the phone. It could
skip the rest of the footage. Mostly a blurry wheel going around in an
underground parking garage.

For five clear squeaks, that blurry wheel was in almost the same position every
time.

**Turn the sound on.** You'll hear what I heard for the first 15 seconds. If you
can barely hear it over the engine, skip to **0:15**. The last five seconds
replay four chirps with most of the engine noise filtered out. I skipped the one
where I was talking.

[Open MP4 (20 seconds)](/video/blog/rear-wheel-squeak.mp4)

## A bug I couldn't reproduce at the shop

![My orange and black Suzuki V-Strom 250 SX at the dealership, with the seat still wrapped in plastic.](/img/blog/motorcycle-squeak-ai/v-strom-250-sx.webp "My Suzuki V-Strom 250 SX, still in the showroom")

Sometimes, on my way back into the garage, I’d hear a little squeak behind me.
It sounded like rubber rubbing against metal. I could pull the clutch all the
way in and still hear it. Once I even heard it while pushing the bike with the
engine off.

The next morning I’d ride through the same garage, listening for it. Nothing.

At Suzuki we lifted the rear wheel and spun it by hand. Naturally, the bike
behaved perfectly. I usually get
[this kind of bug in software](/blog/what-a-developer-adds-to-ai#why-does-a-demo-never-show-it).

The mechanic took the wheel off, checked the bearings, greased the seals,
cleaned the brakes and adjusted the chain. I took it for a spin. The squeak was
gone.

The next day it was back.

If you’ve ever changed five things at once to fix a bug, you know exactly how
much I learned from that test ride.

## I liked the chain theory. It had math.

I put my Pixel about 35 cm from the rear wheel, on the right, and rode around
the garage. I narrated the whole thing. Turning left, going straight, turning
right. I even did a slalom between parked bikes.

I gave Codex the service notes, the photos from the workshop and a few
timestamps where I could hear the squeak. Around 18, 20, 23, 26 and 30 seconds.

I’d almost ruled out the brake disc. It goes around with the wheel. Surely I’d
hear it every turn?

Codex came back with a neat explanation. The
[stock chain has 114 links and the rear sprocket has 40 teeth](https://mc.suzuki.com.ph/wp-content/uploads/2023/11/DS250-V-Strom-250SX.pdf#page=194).
Divide 114 by 40 and you get 2.85 wheel turns before the same link comes back to
the same spot.

With a tyre circumference of about 1.97 m, that’s 5.6 m. At 5 km/h it takes
roughly four seconds. At 10 km/h it takes two. Just about perfect.

Except I’d given it a range of speeds. Neither of us knew how fast I was going
between any two squeaks.

## Four turns took two different amounts of time

I usually [split work between coding agents](/blog/ai-coding-agent-setup). On
December 18, 2026, I put three GPT-6.3 Astra agents on motorcycle duty. One went
through the service records and photos. One looked for the chirps in the audio.
The third counted wheel turns in the video.

My tyre pressure sensor screws onto the valve. Every time that little lump came
past the same opening in the frame, the wheel had done another turn. My blurry
video came with a revolution counter.

Here are five of the clearest examples. The first column is the player clock.
The second is the source time printed on the video. I’ve rounded the turn
counts.

|    Clip |  Source |    Gap | Wheel turns in that gap |
| ------: | ------: | -----: | ----------------------: |
|  0.69 s | 17.99 s |      — |                       — |
|  3.36 s | 20.66 s | 2.67 s |                       3 |
|  6.59 s | 23.89 s | 3.23 s |                       4 |
|  9.49 s | 26.79 s | 2.90 s |                       4 |
| 14.12 s | 31.42 s | 4.63 s |                       7 |

Look at the two fours. The first four turns took 3.23 seconds. The next four
took 2.90. I was speeding up.

Even better, look at where the valve was each time the bike squeaked.

![Five half-second audio samples. In each one the bright chirp falls just after the turquoise line marking the tyre valve passing the same point.](/img/blog/motorcycle-squeak-ai/wheel-timing.webp "Five squeaks lined up by the position of the valve")

Each row shows half a second of sound. The vertical line marks the valve going
past. The bright patch is a short chirp, about a tenth of a second long, around
310–340 Hz. All five peaks fall within about 0.07 seconds of the valve passing
the same spot. The frame rate and motion blur limit how precisely I can time the
valve. My commentary may have drowned out some quieter squeaks.

I’d been asking, _does it squeak every time the wheel goes around?_

I should have asked, _when it does squeak, where’s the wheel?_

A single stiff link ought to come round every 2.85 turns. It’s hard to explain
two gaps of four turns that way. Something that moves with the wheel could pass
the same point every turn and only occasionally make a sound.

That still leaves quite a few suspects. Even the pressure sensor I used to count
the turns gets to be one.

## Back to Suzuki with a 20-second bug report

On 22 December I went back to Suzuki to have the left fork leg replaced under
warranty. I also brought a 20-second video of the squeak and a short message in
Vietnamese for the mechanic.

He took the bike out for a ride. He thought the little chirp was probably coming
from the disc brake. He'd heard noises like that come and go, and he said this
one was too faint to pinpoint.

I appreciated that answer. I had timestamps down to a hundredth of a second and
I couldn't tell him either.

He added a little spring at the rear caliper and lubricated a few joints. I have
a nice close-up of the spring in his hand. I still can't tell you exactly which
part it is.

![The mechanic holds a small coil spring beside the rear brake caliper, just above the disc.](/img/blog/motorcycle-squeak-ai/spring.webp "The spring at Suzuki on 22 December")

I rode home. No squeak.

Last time, it was back the next day. This time it's 26 December and I've had
five quiet days, counting the day of the visit.

I’m giving the spring the credit. The trouble is, once again we changed more
than one thing at a time. I can’t tell how much the lubrication helped.

## What happened just before the squeak?

I'd picked the underground garage because it's quiet. Then I remembered how I
get into it.

There's a ramp down one floor, with speed bumps. I use both brakes to slow down
for them. Then I'm in the spot where I usually heard the squeak.

When I leave in the morning, I pass that same spot _before_ I get to the ramp.
That's the ride where I'd listen for it and hear nothing.

Maybe braking on the way down warmed up the rear disc just enough for a pad to
squeak. I didn’t measure the temperature, and by the time I get to that ramp
I’ve already been riding for a while.

By then I knew how many teeth were on my rear sprocket. I’d forgotten to mention
the speed bumps.
