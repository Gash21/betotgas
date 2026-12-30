# Stored progress

What a rider keeps between rides, without a login. The server stores it in SQLite.

## Identity

The phone makes 32 random bytes once and keeps them as 64 lowercase hex characters. That key is the rider: whoever has it can read and change the progress. The server stores only its SHA-256 hash.

Send it with every call as `Authorization: Bearer <key>`.

## Calls

| Call | Body | Answer |
|---|---|---|
| `GET /api/progress` | | `{ "revision": 3, "progress": {} }` |
| `PUT /api/progress` | `{ "revision": 3, "progress": {} }` | `{ "revision": 4 }` |
| `POST /api/transfer` | | `{ "code": "K7M2PQ9X", "expiresInSeconds": 600 }` |
| `POST /api/transfer/claim` | `{ "code": "K7M2PQ9X" }` | Same as `GET /api/progress` |

- `progress` is an object with one entry per feature, for example `{ "garage": {} }`. A body is at most 16 KB.
- `revision` is the one last read or saved. Use 0 for a new rider.
- The phone wrote `progress`, so the server cannot trust it. Points and records need their own table, filled by the server.

## Errors

Apart from 409, an error the API raises itself has the body `{ "error": "<name>" }`.

| Status | Name | Meaning |
|---|---|---|
| 401 | `bad_key` | The key is missing or malformed |
| 404 | `unknown_rider` | Nothing saved under this key, or it moved to another phone |
| 404 | `bad_code` | Wrong, used or expired code |
| 409 | | Another save came first. The body is the current progress |
| 413 | | Body over 16 KB |
| 429 | `too_many` | Wait before trying again |
| 503 | `storage_off` | This server has no storage. Keep playing with what is on the phone |

## Moving to another phone

1. The old phone asks for a code.
2. The new phone makes its own key and claims the code with it.
3. The progress now belongs to the new key. The old key stops working, and anything the new phone had saved is replaced.

If the answer to a claim gets lost, the new phone repeats it with the same key until the code expires.

## Running it

| Variable | Meaning |
|---|---|
| `BETOTGAS_DATA_DIR` | Folder for the database and backups. Without it nothing is stored and the game still runs |
| `BETOTGAS_CLIENT_IP_HEADER` | Header in which a proxy puts the caller's address, for rate limits. Set it only behind a proxy that always writes it |

The folder must be writable by the user of the image, `nonroot` with id 65532. If the variable is set and the folder cannot be used, the server does not start. `GET /healthz` shows `"storage": true` when it works.

A backup is made each day in `backups` inside that folder, and the last 7 are kept. Copy them somewhere else too, because they are lost together with the disk.

To restore, stop the server and run this with the same `BETOTGAS_DATA_DIR`:

```sh
betotgas-server restore <data folder>/backups/progress-2027-01-15.db
```

It refuses a damaged file or a running server, and keeps the replaced database as `before-restore.db`.
