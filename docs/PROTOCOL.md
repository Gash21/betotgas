# Wire protocol, version 1

One WebSocket per player at `/ws/{code}`. Control messages are JSON text frames. Ride state is binary, little-endian.

A room code is 6 characters from `ABCDEFGHJKMNPQRSTUVWXYZ23456789`. A room holds 8 players and disappears when the last one leaves.

## Control messages

| From | Message | Meaning |
|---|---|---|
| Client | `{"type":"join","version":1,"name":"Aris","color":"#d8342b"}` | Must be the first frame, within 5 seconds |
| Server | `{"type":"welcome","id":3}` | Your player id, 0 to 7 |
| Server | `{"type":"roster","players":[{"id":3,"name":"Aris","color":"#d8342b"}]}` | Full list, sent on every change |
| Server | `{"type":"rejected","reason":"full"}` | `full`, `version` or `invalid`, then the socket closes |

`name` is 1 to 12 characters after trimming. `color` is `#rrggbb`.

## Ride state, client to server, 16 bytes

Sent 10 times per second.

| Offset | Type | Field |
|---|---|---|
| 0 | u8 | Message type, `1` |
| 1 | u8 | Flags: 1 brake, 2 horn, 4 crashed, 8 paused, 16 standing. The top three bits are the wheelie angle, 0 to 7, where 7 is 1.2 rad |
| 2 | u16 | Sequence, wraps |
| 4 | u32 | `s` in centimetres |
| 8 | i16 | `d` in centimetres |
| 10 | i16 | Heading relative to the road, milliradians |
| 12 | u16 | Speed, centimetres per second |
| 14 | i16 | Lean, milliradians, positive to the right |

## Snapshot, server to client, 6 + 16n bytes

Sent every 100 ms if any state changed. It includes the receiver, who ignores their own entry.

| Offset | Type | Field |
|---|---|---|
| 0 | u8 | Message type, `2` |
| 1 | u8 | Player count `n` |
| 2 | u32 | Server time in milliseconds, wraps |
| 6 + 16i | u8 | Player id |
| 7 + 16i | 15 bytes | Bytes 1 to 15 of that player's last ride state |

## Limits

The server closes a socket that sends a frame over 256 bytes, more than 30 frames per second, or nothing for 30 seconds.
