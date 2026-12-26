---
title: "I asked AI about a motorcycle squeak. It counted wheel turns"
description: "I told Codex it could skip the blurry wheel in my motorcycle video. That wheel turned out to be the best clue we had about the squeak."
tldr:
  - "I asked Codex to listen to a squeak and said it could skip most of the video. The best clue was in the part I told it to skip."
  - "Five clear squeaks came about 3, 4, 4 and 7 wheel turns apart, with the wheel in almost the same position each time. One stiff chain link would come round every 2.85 turns."
  - "My mechanic added a small spring at the rear caliper and lubricated a few joints. I've had five quiet days, and I can't prove which change did it."
intro: "I gave Codex a video of my squeaking motorcycle and told it the sound was the part that mattered. Then it started counting wheel turns."
coverImage: "/img/blog/motorcycle-squeak-ai/cover.png"
coverAlt: "An orange line connects the valve on a motorcycle’s rear wheel to two bursts of sound."
coverSize: "720x302"
publishedAt: "2026-12-26"
readTime: 5
topic: "ai-mcp"
---

I asked Codex to listen to my motorcycle squeak. I'd recorded a video, but I
told it the first five seconds were enough to see where I'd put the phone. After
that it was mostly a blurry wheel going around in an underground parking garage,
and it could skip all of it.

The blurry wheel was the best evidence I had. During five clear squeaks, it was
in almost the same position every time.

**Turn the sound on.** The first 15 seconds are what I heard in the garage. If
the engine drowns out the squeak, skip to **0:15**. The last five seconds replay
four of the chirps with most of the engine noise filtered out. I left out the
one I was talking over.

[Open MP4 (20 seconds)](/video/blog/rear-wheel-squeak.mp4)

## It behaved perfectly at the shop

![My orange and black Suzuki V-Strom 250 SX at the dealership, with the seat still wrapped in plastic.](/img/blog/motorcycle-squeak-ai/v-strom-250-sx.webp "My Suzuki V-Strom 250 SX, still in the showroom")

Some days, when I rode back into the garage, something behind me squeaked like
rubber rubbing against metal. Pulling the clutch all the way in didn't stop it.
Once I heard it while pushing the bike with the engine off.

The next morning I'd ride out through the same garage, listening hard. Nothing.

At Suzuki we lifted the rear wheel and spun it by hand. Silence, of course. I
write software for a living, so I've met
[this kind of bug](/blog/what-a-developer-adds-to-ai#why-does-a-demo-never-show-it)
before. It just never needed a lift.

The mechanic was thorough. He took the wheel off, checked the bearings, greased
the seals, cleaned the brakes and adjusted the chain. I took the bike for a spin
and the squeak was gone.

It came back the next day. We'd changed five things at once, so all I'd learned
was that I still had a squeak.

## The chain theory had beautiful math

So I went to collect some evidence. I put my Pixel about 35 cm from the rear
wheel, on the right side, and rode around the garage narrating myself. Turning
left. Going straight. Turning right. I even did a slalom between parked bikes.

Codex got the recording, the service notes, the workshop photos and a few
timestamps where I could hear the squeak, around 18, 20, 23, 26 and 30 seconds.

It also got my opinion. I'd almost ruled out the brake disc, because the disc
goes around with the wheel and surely I'd hear it on every turn.

Codex came back with the chain. The
[stock one has 114 links and the rear sprocket has 40 teeth](https://mc.suzuki.com.ph/wp-content/uploads/2023/11/DS250-V-Strom-250SX.pdf#page=194).
Divide 114 by 40 and the same link returns to the same spot every 2.85 wheel
turns.

My tyre is about 1.97 m around, which makes that 5.6 m of riding. At 5 km/h it
takes roughly four seconds, and at 10 km/h it takes two. My squeaks were a few
seconds apart. I was ready to blame a link.

There was one problem. With a range of speeds that wide, a lot of theories would
fit, and neither of us knew how fast I was going between any two squeaks.

## The blurry wheel had been keeping count

I usually [split work between coding agents](/blog/ai-coding-agent-setup). On
December 18, 2026, I put three GPT-6.3 Astra agents on motorcycle duty. One read
the service records and photos. One searched the audio for chirps. The third
counted wheel turns in the footage I'd said to skip.

That's three agents for a noise about a tenth of a second long.

The third one had something to count because my tyre pressure sensor screws onto
the valve. Each time that little lump passed the same opening in the frame, the
wheel had finished another turn. I'd filmed a revolution counter and called it a
blur.

These are five of the clearest squeaks. The first column is the player clock,
and the second is the source time printed on the video. The turn counts are
rounded.

|    Clip |  Source |    Gap | Wheel turns in that gap |
| ------: | ------: | -----: | ----------------------: |
|  0.69 s | 17.99 s |      — |                       — |
|  3.36 s | 20.66 s | 2.67 s |                       3 |
|  6.59 s | 23.89 s | 3.23 s |                       4 |
|  9.49 s | 26.79 s | 2.90 s |                       4 |
| 14.12 s | 31.42 s | 4.63 s |                       7 |

Look at the two fours. The first four turns took 3.23 seconds and the next four
took 2.90, because I was speeding up. A stopwatch sees two different gaps there.
The wheel sees the same one twice.

Then there's the position of the valve at each squeak.

![Five half-second audio samples. In each one the bright chirp falls just after the turquoise line marking the tyre valve passing the same point.](/img/blog/motorcycle-squeak-ai/wheel-timing.webp "Five squeaks lined up by the position of the valve")

Each row is half a second of sound, and the vertical line is the valve going
past. The bright patch is the chirp, at around 310–340 Hz. All five peaks land
within about 0.07 seconds of the valve passing the same spot.

The frame rate and the motion blur limit how precisely I can time the valve. My
own commentary may also have buried a few quieter squeaks.

## I'd been asking the wrong question

I wanted to know whether it squeaked every time the wheel went around. It
didn't, so I'd nearly let the disc go.

The better question was where the wheel was when it did squeak.

A single stiff link should come round every 2.85 turns, which makes two gaps of
four turns hard to explain. Something that moves with the wheel could pass the
same point on every turn and only make a noise now and then.

That put the disc back on the list, along with everything else that goes around
with the wheel. The pressure sensor is on it too. My best witness is also a
suspect.

## Back to Suzuki with a 20-second bug report

On 22 December I was due at Suzuki anyway, to have the left fork leg replaced
under warranty. I brought the 20-second video and a short message in Vietnamese
for the mechanic.

He took the bike out for a ride. He thought the little chirp was probably coming
from the disc brake. He'd heard noises like that come and go, and this one was
too faint to pinpoint.

I liked that answer. I had timestamps down to a hundredth of a second and I
couldn't name the part either.

Then he added a little spring at the rear caliper and lubricated a few joints.

![The mechanic holds a small coil spring beside the rear brake caliper, just above the disc.](/img/blog/motorcycle-squeak-ai/spring.webp "The spring at Suzuki on 22 December")

That's the spring in his hand. I have a lovely close-up of it and still can't
tell you exactly which part it is.

I rode home without a squeak. Last time the quiet lasted until the next day.
Today is 26 December, and I've had five quiet days, counting the day of the
visit.

I'm giving the spring the credit. It's tiny, and it arrived right before the
silence. So did the lubrication, though, and I can't tell how much that helped.
Once again we'd changed more than one thing at a time.

## The part I forgot to mention

I'd picked the underground garage for the recording because it's quiet. Only
later did I think about how I get into it.

There's a ramp down one floor, with speed bumps, and I use both brakes to slow
down for them. At the bottom is the spot where I usually heard the squeak.

In the morning I pass that same spot _before_ I reach the ramp. That's the ride
where I'd listen for the squeak and hear nothing.

Maybe braking on the way down warmed the rear disc just enough for a pad to
squeak. I never measured the temperature, and by the time I reach the ramp I've
already been riding for a while, so it's still a guess.

I'd narrated every left turn, every right turn and a slalom between parked
bikes. I never said a word about the speed bumps.
