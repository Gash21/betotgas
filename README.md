# Betot Gas

A motorbike touring game for phone browsers. Ride misty mountain roads, such as parts of the real ones over Puncak and Gunung Lawu, in a room of up to 10 riders joined by a code. No install and no login.

Play it at <https://betotgas.arisjirat.com>.

## Controls

| | Phone | Keyboard |
|---|---|---|
| Throttle | Hold Gas for full, slide down to ease off | Up or W (full) |
| Front brake | Depan | Down or S (both brakes) |
| Rear brake | Belakang | Space |
| Steer | Drag on the left half, or tilt the phone (set it in the pause menu) | Left and right, or A and D |
| Wheelie on a scooter | Hold Angkat, tap it to balance, let go to come down | Left Shift with the throttle open |
| Wheelie on a bike with a clutch | Hold Kopling and Gas until the engine is loud, let Kopling go, then balance with Gas and Belakang: slide down or the front goes over | The same with Left Shift, Up and Space |
| Stand on the pegs | Berdiri | F |
| Push backwards with the feet | Stop, then hold Mundur | Stop, then hold R |
| Cockpit camera | Handlebar icon | C |
| Horn | Horn icon | H |

The front brake stops you fastest, but a full squeeze while leaning in the rain puts you on the ground.

## Run it

You need Node.js 22 and Rust 1.95 or newer.

```sh
(cd client && npm ci && npm run build)
(cd server && cargo run)
```

Open <http://127.0.0.1:8080>. To fill a room with bots, run `node scripts/bots.mjs ws://127.0.0.1:8080 ABC234 9` in `client`.

## How it works

```mermaid
flowchart TB
    input[Touch or tilt] --> physics[Bike physics, 120 Hz]
    physics --> scene[Three.js scene]
    physics -->|16 bytes, 10 times a second| server[Rust server: rooms in memory]
    server -->|snapshot of the room| prediction[Friend prediction]
    prediction --> scene
```

- `client`: TypeScript and Three.js. Plants, sky, road textures and sounds are generated in code.
- `server`: one Rust binary that serves the game and relays rooms.
- `models`: the bike, rider and buildings, written in [Sculta](https://github.com/wrong-nebula/sculta) and built to GLB without a GPU.

See [CONTRIBUTING.md](CONTRIBUTING.md) to help, [docs/PLAN.md](docs/PLAN.md) for what is next and [docs/PROTOCOL.md](docs/PROTOCOL.md) for the wire format.

## What the game records

The server keeps who plays, for how long and from where: the name you ride under and your address for 14 days, and after that only the device, city, route and bike. [docs/MONITOR.md](docs/MONITOR.md) lists all of it.

## Licence

MIT. See [CREDITS.md](CREDITS.md) for outside work.
