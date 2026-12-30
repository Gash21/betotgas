# Benchmark

What we aim for, and how to judge it the same way. The goal is a ride that looks, sounds and feels like a misty afternoon on a mountain road in West Java, on a phone.

Do not add pictures or recordings of other games here. Compare with them privately, and put only our own screenshots in a pull request.

## Scenes

Judge the picture in the fixed scenes of `client/scripts/scenes.json`, so two people look at the same thing.

| Scene | Shows |
|---|---|
| start | Gate, parked bike, first impression |
| warung | Chase camera, low sun, roadside place |
| bend | Lean, chevrons, barrier, distant hills |
| cockpit | Dashboard, mirrors, hands, road close up |
| standing | Rider pose and clothes from behind |
| rain | Wet road, spray, rain, fog |
| portrait | A phone held upright |

## Score

Give each row 0 to 5. The table says what 0, 3 and 5 are. A ticket that touches a row says its score before and after, and why.

| | 0 | 3 | 5 |
|---|---|---|---|
| Light | Flat, no direction | Clear sun side and shadow side | Warm haze in layers, glow around the sun, shadows across the road |
| Road | One flat colour | Grain, lines and a wet look | Cracks, worn paint, puddles that mirror the sky, sharp at the front wheel |
| Plants | Repeated flat shapes | Several kinds, dense near the road | Species you can name, moving in wind, no visible repeats or popping |
| Places | Empty roadside | A warung and signs | Villages, terraces and traffic that make each kilometre different |
| Bike | Toy shapes | Right proportions and materials | Panel gaps, bolts, cables, reflections, working dashboard |
| Rider | Stiff doll | Right pose, clear clothes | Joints that bend, looks into bends, puts a foot down, clothes with folds |
| Ride | Slides on rails | Lean, brakes and weight feel different | You can feel engine braking, front dive, a locked wheel, and paint in the rain |
| Sound | A single tone | Engine, wind and horn | Load, engine braking, brake friction, tyre squeal and passing friends, clear without looking |
| HUD | Covers the road | Readable, nothing overlaps | Readable at a glance in the sun, one thumb for each hand |

## Today

Scored on 30 December 2026 by the first author, from these scenes and without a phone. Replace these with scores from riders.

| Light | Road | Plants | Places | Bike | Rider | Ride | Sound | HUD |
|---|---|---|---|---|---|---|---|---|
| 3 | 2 | 3 | 2 | 3 | 2 | 3 | 2 | 3 |

## Limits that come first

A higher score does not count if it breaks one of these.

- 30 FPS, steady, on a real mid-range phone with 8 riders.
- First load under 8 MB.
- Nothing copied, and every outside asset listed in `CREDITS.md`.
