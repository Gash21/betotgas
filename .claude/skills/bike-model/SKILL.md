---
name: bike-model
description: Model or improve a motorbike in Betot Gas so it looks like a real bike on Indonesian roads. Use for a new scooter, sport, naked or retro bike, for "it looks like a toy", "too fat", "compare it with the real one", wrong proportions, or adding close-up detail. Read the sculta-model skill first for the language, groups, materials and budgets.
---

# Motorbike models

Shape first, detail second. Bolts and vents on a wrong outline still look like a toy.

## Steps

1. **Find the numbers.** Look up length, width, height, wheelbase, seat height, ground clearance and tyre sizes on the maker's page or brochure. Find the maker's size drawing with a side, front and top view. Never work from memory.
2. **Keep references out of the repository.** Save drawings and photos in a temporary folder.
3. **Read coordinates from the drawing.** Run `scripts/overlay.py` on the current model. The first panel is the drawing with a grid in metres.
4. **Build the big masses**, then compare the outline before adding any detail.
5. **Colour by region**, then add mechanical parts.
6. **Take close-up photos** with `npm run bike-studio` in `client`. It uses the game's own light. The Sculta preview hides problems.
7. **Overlay again** and write down what still differs, with numbers.
8. **Check the rider and the cockpit**, then rebuild the far version to the same outline.

## Tools

```sh
cd models && npm run build -- matic matic_far
node .claude/skills/bike-model/scripts/part_triangles.mjs models/out/matic.glb
python3 .claude/skills/bike-model/scripts/overlay.py drawing.jpg matic side out.png --front-axle 790 --rear-axle 1243 --ground 810 --wheelbase 1.325
cd client && npm run bike-studio -- matic shots front right seat front+rider chase+rider+bend-left
cd client && npm run screenshots -- shots cockpit
```

`overlay.py` needs Python with Pillow and NumPy. A model over its budget is not copied to the client, so the studio then still shows the old one.

## Proportions of a 160 cc adventure scooter

Metres from the point on the ground midway between the axles. Front is negative.

| Part | Position |
|---|---|
| Axles | -0.66 and 0.66 |
| Nose tip | -0.73, height 0.72, right above the front axle |
| Screen | From -0.72 at 0.80 up to -0.38 at 1.19 |
| Grips | -0.17, height 1.03, 0.33 to each side |
| Lowest point of the tunnel | -0.08, height 0.58 |
| Seat | Rider at height 0.78, passenger at 0.88 |
| End of the tail | 0.90, height 0.83 |
| Bottom of the lower cowl | Height 0.17, from -0.34 to 0.10 |
| Widest point | 0.26 to each side, near height 0.7 |

Other kinds of bike need their own table. Do not stretch this one.

## What makes it read as real

- The nose sits above the front wheel, not in front of it.
- Nose, tunnel and tail are one flowing body. A flat floor with a gap in the middle looks like a toy.
- The panel under the bars is slim: about 0.15 to each side at the back, with hollow side pockets and a black inner face. A solid painted block there looks fat.
- The lower body is deep and black. Paint covers less than half of the side.
- The tail is short, high and black underneath.
- Tyre tread is shallow. Blocks that stick out look like an off-road tyre.
- Paint is satin, plastics are dark grey instead of pure black, and wheels are black. Keep gold for small parts: springs, caliper and bolts.
- One thin line that follows a crease does more than many decals.
- The engine side is full: gearbox cover, air box, bolts and exhaust. Empty space behind the footrest looks wrong.

## Sculta techniques

- Describe a body as rows of half outlines, one for each distance to the front, and mirror them into a `loft`. The same point number in every row makes a crease.
- For lamps, vents and dark panels, grow the body by 4 to 7 mm and `intersect` it with a shape drawn from the front or the side. The panel then follows the surface.
- For a panel gap, run a thin dark `tube` along one point number.
- Hollow a pocket with `cut`, then put a dark core inside.
- Pass the rows through `finer(rows, 2)` from `matic.sculta` for a flowing body. It adds curved rows in between and keeps the creases. Without it, paint looks cut from cardboard.
- A loft cannot fold under itself. Where the top leans back over a lower part, as under the bars, use two bodies that overlap.
- Finish painted bodies with `smooth(42)`. Hard creases stay and facets go.
- Always pass `segs`. A handlebar without it cost 2,500 triangles. Keep small parts such as tread separate, because joining them with `add` splits the large one.
- A `def` cannot take another `def` as an argument, and a macro after `|` needs brackets, as in `| paint()`.

## Contact points

`client/src/bike/contacts.ts` holds the grips and footrests, and the rider's joints reach for them. When you move the bars or the floor, change these numbers, `contacts.test.ts`, the pose in `rider/joints.test.ts` and the eye height, then look at the cockpit and `front+rider`.

## Brands

Real size and layout are fine. Logos, model names, and a copy of one maker's lamps or panel pattern are not. Draw your own.

Run `npm run menu-pictures` in `client/` after adding or changing a choice, and commit the pictures. The menu shows them, and a test fails when one is missing.
