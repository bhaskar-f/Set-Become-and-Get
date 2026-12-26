# Get Set Type, the event site

Plain pages with no build step. `index.html` and `how`, `prizes`, `rules` and `points` are pages of their own, drawn by
`pixel/`. Every other address opens `app.html` and `app.js`. The API is in `backend/src/routes/event.routes.js`; the rules and scoring are in
`backend/src/services/event-rules.js`, tested with the other backend tests.

- On this computer: run the API, then `node events/dev.js` and open http://localhost:5600.
- Online: a separate Vercel project with `events` as its root folder and `events.setbget.in` as its domain. The API
  accepts that address by default; set `EVENT_ORIGIN` on the API to use another.
- Organiser page: `/admin`, for accounts with the ADMIN or SUPER_ADMIN role. Times, texts, checks, finalists and results are there.
- Race texts and the real checking limits live only in the database. This repository is public: never add them here.
