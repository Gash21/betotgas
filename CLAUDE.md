# Betot Gas

A motorbike touring game for phone browsers. Up to 8 friends ride the same road together, joined by a room code, with no login.

Several people and agents work here at once. Stay inside one area per branch, and change a contract before the code that depends on it.

## Areas

| Path | Owns | Must not |
|---|---|---|
| `client/src/road` | Road spline, `s`/`d` coordinates, surface grip | Import Three.js |
| `client/src/ride` | Bike physics | Import Three.js, read the clock, use `Math.random` |
| `client/src/scene` | Three.js scene, models, scenery, camera, quality scaling | Change ride state |
| `client/src/net` | WebSocket, binary codec, friend prediction | Touch the DOM |
| `client/src/ui` | Input, HUD, room screens, audio | Run physics |
| `server` | Rooms, relay, static files (Rust, axum) | Simulate bikes |
| `models` | `.sculta` sources and the GLB build into `client/src/scene/models` | Hold hand-edited GLB files |

## Contracts

- Units are metres, seconds and radians. `s` is distance along the road, `d` is the offset from the centre line, positive to the right.
- Physics runs at a fixed 120 Hz.
- The wire format is `docs/PROTOCOL.md`. Client and server both test against `docs/protocol-fixtures.json`.
- Model names, axes and triangle budgets are in the `sculta-model` skill.

A contract change goes in its own pull request, with both sides updated.

## Rules

- Never copy code, models, textures or text from another game. Outside assets need a licence that allows commercial use and a line in `CREDITS.md`.
- This repo is public. No IP addresses, proxy config, tokens or deploy manifests.
- Names explain the code. Comments are for a reason the code cannot show, one line at most.
- Conventional Commits: `type(scope): subject`, with the area as the scope.
- No AI attribution in commits, pull requests or files.

## Merging and deploying

- Every change reaches `main` through a pull request with green checks. Direct pushes are blocked.
- Only the owner merges. An agent opens the pull request, reports it and stops there, even if it has the rights to merge.
- Merging is the approval to deploy: the image built from `main` goes live by itself. Never deploy another branch or a local build.
- Merge commits only, so branches stacked on each other stay valid. Update a branch by merging `main` into it, never by force pushing.
- Unfinished work may land on `main` if it is off by default.

## Run it

Build the client, then start the server and open <http://127.0.0.1:8080>:

```sh
(cd client && npm ci && npm run build) && (cd server && cargo run)
```

`npm run dev` in `client` adds hot reload, and `jumpTo(700)` in its console moves the bike to 700 m. `node scripts/bots.mjs ws://127.0.0.1:8080 ABC234 7` fills a room with seven bots.

## Before a pull request

Run the checks for the area you changed. CI runs all of them.

- `client`: `npm run check`
- `server`: `cargo fmt --check && cargo clippy -- -D warnings && cargo test`
- `models`: `npm run build`

A change to ride feel or frame rate needs a test on a real phone. A desktop or headless browser does not count.

## Skills

`sculta-model` for 3D models, `ride-feel` for physics and handling, `netcode` for multiplayer.
