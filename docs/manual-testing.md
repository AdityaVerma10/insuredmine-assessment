# Manual testing checklist

Start MongoDB, then run `npm run pm2:start`. `mongosh` commands assume the default database.

## Import

- [ ] `GET /api/health` returns `200` and `"database": "connected"`.
- [ ] Importing the assessment CSV returns `importedRows: 1198` and `skippedRows: 0`.
- [ ] `mongosh insuredmine` shows these counts with `db.<collection>.countDocuments()`: agents 3, users 1198, accounts 1193, categories 19, carriers 46, policies 1198.
- [ ] Importing the same file again reports `created: 0` everywhere, and the counts do not change.
- [ ] The same data saved as `.xlsx` also imports without creating new records.
- [ ] A `.txt` file returns `415`, and a request without a file returns `400`.
- [ ] A CSV without the `policy_number` column returns `400` and names the column.

## Search and aggregation

- [ ] Searching a full name from the file returns that policy with its category, carrier, agent, account and user.
- [ ] Searching part of the name in a different case also finds it.
- [ ] An unknown name returns `200` with an empty list.
- [ ] A missing `username` returns `400`.
- [ ] The aggregate endpoint returns 1198 as the total, and `?page=2&limit=5` returns the next five users.

## Scheduled messages

- [ ] Schedule a message two minutes ahead. It is in `db.scheduled_messages` as `pending`, and not in `db.messages`.
- [ ] After two minutes it appears in `db.messages`.
- [ ] Schedule another one, run `npx pm2 stop insuredmine-api`, wait until the time has passed, then run `npx pm2 start insuredmine-api`. The message is inserted within a few seconds, once.
- [ ] A past date, `2030-02-30` and `25:00` each return `400`.

## CPU restart

- [ ] In one terminal run `npm run pm2:logs`, and in another run `npm run demo:cpu`.
- [ ] After 15 to 30 seconds the log shows `Shutting down: high CPU usage`, then `Server is running`.
- [ ] `npm run pm2:status` shows a higher restart count, and `/api/health` shows a new `processId`.
- [ ] With `npm start` instead of PM2, the same load only logs a warning.

If the load script does not reach 70% on a fast machine, run it in two terminals or set `CPU_THRESHOLD_PERCENT=30` in `.env` for the demonstration. Run `npm run pm2:stop` when finished.
