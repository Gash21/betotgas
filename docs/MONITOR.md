# Monitor

A live page of who is playing, what goes wrong and who tries to break in. It is served on its own address, never on the address of the game.

## Running it

| Variable | Meaning |
|---|---|
| `BETOTGAS_MONITOR_ADDRESS` | Address and port of the page, such as `127.0.0.1:8081`. Without it there is no page |
| `BETOTGAS_STATS_DIR` | Folder for `stats.db`. Without it the page only knows what happened since the server started |
| `BETOTGAS_CLIENT_IP_HEADER` | Header in which a proxy puts the caller's address |
| `BETOTGAS_CITY_HEADER`, `BETOTGAS_COUNTRY_HEADER` | Headers in which a proxy puts where the caller is |

The page has no login and shows addresses of players. Keep it on a private address, or behind a proxy that asks for a password.

Set the headers only behind a proxy that always writes them, since anyone can send them otherwise. Behind a proxy without the address header, everyone looks like one caller.

## What is kept

| Data | Where | How long |
|---|---|---|
| Name and address of a player, events, errors in the game | `stats.db` | 14 days |
| Random visitor number (hashed), device, city, country, rides with route, bike and length | `stats.db` | Until deleted |
| How many people play, once a minute | `stats.db` | 400 days |
| Addresses that look for holes, and the fake password each was given | `stats.db` | 90 days after the last try |

A room code is shown while the room is open and never stored.

## Visits

Each open page of the game holds one WebSocket at `/ws/visit`, also without a room. The game never waits for it.

| Message from the phone | Meaning |
|---|---|
| `{"type":"hello","version":1,"visitor":"<32 hex>","page":"<32 hex>","resumed":false}` | Must be the first frame, within 30 seconds. The server answers `{"type":"welcome"}`, and the rest waits for that. `visitor` stays on the phone, `page` is new for each page load |
| `{"type":"ride","number":1,"route":"puncak","bike":"matic","name":"Aris","body":"male","room":null,"seconds":0,"resumed":false}` | A ride started, or goes on after a lost connection. `number` counts the rides of this page |
| `{"type":"crash"}`, `{"type":"finish"}`, `{"type":"menu"}` | What happened in that ride |
| `{"type":"error","message":"..."}` | Something in the game broke, at most 200 characters |

The server closes a socket after an invalid message, more than 60 frames in a minute or 20 seconds of silence. It pings every 5 seconds, which also measures the latency.

## Honeypot

The game answers some paths only a scanner asks for, such as `/.env`, with a fake password. There is no admin and the password opens nothing.

```mermaid
flowchart TB
    scan[Someone asks for /.env] --> bait[Gets a password made for that address]
    bait --> login[Sends it to /admin/login, or in an address or a header]
    login --> alarm[The page names both addresses]
```

- Every address gets its own password, so using it from another address still leads back to the first.
- Looking for other holes, or for ten pages that do not exist within ten minutes, is counted without an answer.
- What is typed into the fake login is searched for the fake password and never kept.
