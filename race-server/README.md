# Typing race server

A Cloudflare Worker with one Durable Object per race room. The website's race screens
(`frontend/typing/race.js`) connect to it over a WebSocket. It stores only the room: the
names people choose, their progress and the passage. A room is deleted about ten minutes
after the last person leaves.

- `src/room.js` is the referee (rules, timing, finishing order), tested by `npm test`.
- `src/worker.js` connects the referee to Cloudflare.

## Public races and leaderboard

Friend rooms have five-letter codes. `/match` hands out six-letter public rooms, which start
by themselves once two people are in. A second Durable Object (`RaceHub`) does the matching and
keeps each week's top 20: public races only, finishers with 90% accuracy or better. Names are
chosen by players and are not moderated yet.

## First deploy

1. Create a free Cloudflare account.
2. In this folder run `npx wrangler login`, then `npx wrangler deploy`.
3. Copy the address it prints, change `https://` to `wss://`, and add it to the frontend
   project on Vercel as `RACE_SERVER_URL`.
4. Redeploy the frontend. The "Race your friends" entry appears only when this is set.

Only the sites in `ALLOWED_ORIGINS` (see `wrangler.jsonc`) may connect.

## Free plan

100,000 requests and 13,000 GB-s a day, reset at 00:00 UTC. A racer sends one message per
word, about 40 a race, and its position inside the word at most three times a second so others
can watch it type (up to a few hundred messages a race). Past the limit, requests fail until the reset.
Check current limits: https://developers.cloudflare.com/durable-objects/platform/pricing/
