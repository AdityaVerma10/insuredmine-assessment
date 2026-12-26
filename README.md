# InsuredMine Node.js Assessment

A REST API that imports insurance policies from CSV or XLSX files into MongoDB, searches and aggregates them, schedules messages, and restarts itself when CPU usage stays high.

Built with Node.js, Express 5, MongoDB, Mongoose, worker threads, Multer, node-cron and PM2.

## Requirements covered

| Requirement | Where |
| --- | --- |
| Upload CSV/XLSX using worker threads | `POST /api/import`, `src/workers/import.worker.js` |
| Search policies by username | `GET /api/policies/search` |
| Policies grouped by user | `GET /api/policies/aggregate` |
| Six separate collections | `agents`, `users`, `accounts`, `categories`, `carriers`, `policies` |
| Restart at 70% CPU | `src/workers/cpuMonitor.worker.js`, `ecosystem.config.js` |
| Insert a message at a given day and time | `POST /api/messages/schedule` |

## Setup

You need Node.js 20.19 or newer and MongoDB 6 or newer.

```bash
npm install
cp .env.example .env
```

Set `MONGODB_URI` in `.env`. Three common options:

- **MongoDB installed locally:** keep the default `mongodb://127.0.0.1:27017/insuredmine`.
- **Docker:** run `docker run -d --name insuredmine-mongo -p 27017:27017 mongo:8` and keep the default.
- **MongoDB Atlas:** use your connection string with a database name, such as `mongodb+srv://USER:PASSWORD@HOST/insuredmine`, and allow your IP address in Atlas.

The collections and indexes are created when the server starts.

## Running

```bash
npm start            # without automatic restarts
npm run dev          # restarts when a source file changes

npm run pm2:start    # with CPU-based automatic restarts
npm run pm2:logs
npm run pm2:status
npm run pm2:stop

npm test
```

The CPU monitor always measures usage, but it only restarts the server under PM2. With `npm start` nothing would bring the process back, so it logs a warning instead.

The first `npm test` downloads a temporary MongoDB for the tests. To use your own server, set `TEST_MONGODB_URI` to an **empty** database, because the tests clear it.

## Configuration

| Variable | Default | Meaning |
| --- | --- | --- |
| `PORT` | `3000` | HTTP port |
| `MONGODB_URI` | none, required | MongoDB connection string |
| `MAX_UPLOAD_SIZE_MB` | `10` | Largest accepted file |
| `IMPORT_TIMEOUT_MS` | `120000` | Stops an import that runs longer than this |
| `DEFAULT_TIMEZONE` | `Asia/Kolkata` | Used when a scheduled message has no timezone |
| `CPU_THRESHOLD_PERCENT` | `70` | Restart threshold; 100 means one full CPU core |
| `CPU_SAMPLE_INTERVAL_MS` | `5000` | Time between measurements |
| `CPU_CONSECUTIVE_SAMPLES` | `3` | High measurements in a row needed to restart |
| `CPU_WARMUP_MS` | `15000` | High usage is ignored for this long after startup |

## API

A Postman collection is in `postman/insuredmine-assessment.postman_collection.json`. The examples below use invented data.

Errors always look like this. `details` appears only when there is more to say.

```json
{ "success": false, "error": { "message": "username query parameter is required" } }
```

### POST /api/import

Send one `.csv` or `.xlsx` file as `multipart/form-data` in the `file` field.

```bash
curl -F "file=@/path/to/policies.csv" http://localhost:3000/api/import
```

```json
{
  "success": true,
  "data": {
    "totalRows": 3,
    "importedRows": 2,
    "skippedRows": 1,
    "collections": {
      "agents": { "created": 1, "existing": 0 },
      "users": { "created": 2, "existing": 0 },
      "accounts": { "created": 2, "existing": 0 },
      "categories": { "created": 1, "existing": 0 },
      "carriers": { "created": 1, "existing": 0 },
      "policies": { "created": 2, "existing": 0 }
    },
    "rowErrors": [{ "rowNumber": 4, "errors": ["policy_number is required"] }]
  }
}
```

Valid rows are imported even when others are invalid. The first 50 row errors are returned. Row numbers count the header as row 1 and match the file as long as no cell contains a line break and there are no blank lines.

| Status | Reason |
| --- | --- |
| 400 | No file, unreadable file, missing columns, or no valid rows |
| 409 | Another import is running |
| 413 | File is too large |
| 415 | Not a `.csv` or `.xlsx` file |
| 503 | Database is not available |
| 504 | Import timed out |

### GET /api/policies/search?username=

Case-insensitive, and matches any part of the name. Optional: `page` (default 1) and `limit` (default 20, maximum 100).

```bash
curl "http://localhost:3000/api/policies/search?username=asha"
```

```json
{
  "success": true,
  "data": [
    {
      "_id": "665f1c2ab1e4a2c3d4e5f601",
      "policyNumber": "POLICY-1",
      "policyStartDate": "2026-01-01T00:00:00.000Z",
      "policyEndDate": "2026-12-31T00:00:00.000Z",
      "category": { "_id": "665f1c2ab1e4a2c3d4e5f602", "categoryName": "Personal Auto" },
      "carrier": { "_id": "665f1c2ab1e4a2c3d4e5f603", "companyName": "Acme Insurance" },
      "agent": { "_id": "665f1c2ab1e4a2c3d4e5f604", "agentName": "Test Agent" },
      "account": { "_id": "665f1c2ab1e4a2c3d4e5f605", "accountName": "Asha Rao & Ravi Rao" },
      "user": {
        "_id": "665f1c2ab1e4a2c3d4e5f606",
        "firstName": "Asha Rao",
        "dob": "1990-05-20T00:00:00.000Z",
        "address": "1 Test Street",
        "phoneNumber": "5550100",
        "state": "NC",
        "zipCode": "27028",
        "email": "asha@example.com",
        "gender": "Female",
        "userType": "Active Client"
      }
    }
  ],
  "pagination": { "page": 1, "limit": 20, "total": 1, "totalPages": 1 }
}
```

A name with no match returns `200` with an empty `data` array.

### GET /api/policies/aggregate

Users with the most policies come first. Accepts the same `page` and `limit`.

```json
{
  "success": true,
  "data": [
    {
      "policyCount": 2,
      "user": {
        "_id": "665f1c2ab1e4a2c3d4e5f606",
        "firstName": "Asha Rao",
        "email": "asha@example.com",
        "phoneNumber": "5550100",
        "state": "NC"
      },
      "policies": [
        {
          "_id": "665f1c2ab1e4a2c3d4e5f607",
          "policyNumber": "POLICY-2",
          "policyStartDate": "2026-03-01T00:00:00.000Z",
          "policyEndDate": "2026-12-31T00:00:00.000Z",
          "categoryName": "Homeowners",
          "companyName": "Acme Insurance"
        },
        {
          "_id": "665f1c2ab1e4a2c3d4e5f601",
          "policyNumber": "POLICY-1",
          "policyStartDate": "2026-01-01T00:00:00.000Z",
          "policyEndDate": "2026-12-31T00:00:00.000Z",
          "categoryName": "Personal Auto",
          "companyName": "Acme Insurance"
        }
      ]
    }
  ],
  "pagination": { "page": 1, "limit": 20, "total": 1, "totalPages": 1 }
}
```

### POST /api/messages/schedule

| Field | Required | Format |
| --- | --- | --- |
| `message` | yes | Text, up to 5000 characters |
| `day` | yes | `YYYY-MM-DD` |
| `time` | yes | 24-hour `HH:mm` or `HH:mm:ss` |
| `timezone` | no | IANA name such as `Asia/Kolkata` |

```bash
curl -X POST http://localhost:3000/api/messages/schedule \
  -H "Content-Type: application/json" \
  -d '{"message":"Policy renewal reminder","day":"2030-06-15","time":"10:30","timezone":"Asia/Kolkata"}'
```

Response, `201 Created`:

```json
{
  "success": true,
  "data": {
    "id": "665f1c2ab1e4a2c3d4e5f608",
    "message": "Policy renewal reminder",
    "scheduledFor": "2030-06-15T05:00:00.000Z",
    "scheduledForLocal": "2030-06-15T10:30:00+05:30",
    "timezone": "Asia/Kolkata",
    "status": "pending"
  }
}
```

At that time the message is inserted into the `messages` collection.

### GET /api/health

Returns `200`, or `503` when the database is disconnected.

```json
{
  "success": true,
  "data": {
    "status": "ok",
    "database": "connected",
    "processId": 4242,
    "uptimeSeconds": 60,
    "cpu": {
      "percent": 1.2,
      "sampledAt": "2026-01-01T10:00:00.000Z",
      "thresholdPercent": 70,
      "autoRestartEnabled": true
    }
  }
}
```

## Project structure

```
├── ecosystem.config.js          PM2 settings and restart limits
├── postman/                     Postman collection
├── docs/manual-testing.md       Manual testing checklist
├── scripts/generate-load.js     Raises CPU usage to demonstrate the restart
├── src/
│   ├── server.js                Startup and graceful shutdown
│   ├── app.js                   Express app
│   ├── config/                  Environment variables and database connection
│   ├── routes/                  API routes
│   ├── controllers/             Request validation and responses
│   ├── services/                Business logic
│   ├── workers/                 Import and CPU monitor threads
│   ├── models/                  Mongoose models
│   ├── middlewares/             File upload and error handling
│   └── utils/                   Small shared helpers
└── tests/
```

## Data model

```
Account <── User <── Policy ──> Category
                       ├──────> Carrier
                       └──────> Agent
```

Arrows are `ObjectId` references. A policy refers to its agent because the agent belongs to the sale, and a user refers to an account because one account can cover several people.

Two more collections support scheduling: `scheduled_messages` holds waiting messages and `messages` holds inserted ones.

### How records are identified

| Collection | Unique key |
| --- | --- |
| Agent, Account, Category, Carrier | Name, ignoring case and extra spaces |
| User | First name + email + date of birth |
| Policy | Policy number |

Each key has a unique index and imports use upserts, so importing a file again updates records instead of duplicating them.

## What the dataset looks like

The supplied file has 28 columns and 1,198 rows.

| Finding | Decision |
| --- | --- |
| `firstname` holds full names, and there is no username column | `firstname` is used as the username, and search matches part of it |
| 47 email addresses are shared by different people | Email alone does not identify a user |
| Every row has a different `firstname`, so each user has exactly one policy | The aggregation supports many policies per user, but shows one each for this file |
| 5 account names are used by two different people each | They share one account |
| 463 rows have no gender, and 18 have no address, state or ZIP code | Imported; the fields are left unset |
| 3 ZIP codes end in an unfilled mask (`-____`) | The mask is removed |
| Many carrier names end in `_Copy` | Kept as separate carriers, because merging them could be wrong |
| Phone numbers use several formats, some with extensions | Kept as supplied |
| Five columns are completely empty | Ignored, along with other columns the task does not ask for |

## Assumptions

- Agent, first name, account, category, carrier, policy number and both policy dates are required in every row. Other values may be blank.
- A blank cell never erases a stored value when a file is imported again.
- If a user's name, email or date of birth changes, they are treated as a new user.
- Dates are `YYYY-MM-DD` or US-style `M/D/YYYY`, or real date cells in XLSX. They are stored as midnight UTC.
- For XLSX files, the first sheet is imported.
- "Day" in the scheduling API means a calendar date, not a weekday.
- Authentication is not part of the task. This API returns personal data, so it needs authentication before real use.

## Design decisions

### Import

The upload is saved to a temporary file and passed to a worker thread, which parses, validates and saves it over its own database connection. The main thread stays free to answer other requests. The worker has a timeout, its errors become normal API errors, and the temporary file is always deleted.

Records are written with `bulkWrite` in batches of 500. Referenced records are saved before policies. There is no transaction, because those need a MongoDB replica set and would make local setup harder. If an import stops halfway, uploading the file again completes it.

One import runs at a time, which keeps memory and CPU use predictable.

### CPU monitoring

`process.cpuUsage()` reports the CPU time used by the whole process. The monitor compares it with elapsed time every 5 seconds. **100% means one full core**, because JavaScript runs on one main thread. Averaging across all cores would show a completely busy server as 12.5% on an 8-core machine, and it would never reach 70%. Worker threads can push the value above 100%.

The monitor runs in its own worker thread, so it still works when the main thread is frozen. After three high measurements in a row:

1. The server stops accepting connections, finishes current requests and exits.
2. If it is still running after 11 seconds, the monitor kills the process.
3. PM2 starts a new process.

Restart loops are prevented in four ways:

- Three high measurements in a row are needed, so a short spike is ignored.
- Measurements in the first 15 seconds after startup do not count.
- PM2 waits longer before each repeated restart.
- PM2 stops restarting after five exits that each happen within 60 seconds of starting. The status becomes `errored`, and `npx pm2 restart insuredmine-api` starts it again.

If you change the CPU settings, keep warm-up + (interval × samples) + 11 seconds below `min_uptime` in `ecosystem.config.js`, or the last limit will not apply.

### Scheduled messages

A message is saved in MongoDB before the API responds. Every second, a node-cron task inserts the messages that are due. A timer in memory would be lost on restart, but this check simply finds anything overdue and inserts it, so messages also survive downtime and database errors.

Inserting uses an upsert on a unique `scheduledMessageId`. If the server stops between inserting a message and marking it delivered, the retry does not create a second copy.

Times are converted from the given timezone to UTC. A local time that is skipped by daylight saving is rejected.

## Known limits

- Partial-name search cannot use a normal index. It is fast for this dataset, but a much larger one would need MongoDB text or Atlas Search.
- The whole file is read into memory, which suits the 10 MB limit. Much larger files should be streamed.
- CPU usage is measured for one server process. Several instances would each monitor themselves.
