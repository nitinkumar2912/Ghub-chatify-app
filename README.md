# mingle.

A real-time one-to-one chat app. Messages, typing, presence and read receipts are live, and anything written offline is sent once, in order, when the connection returns.

**Live:** https://ghub-chatify-app.onrender.com (free hosting: the first visit after a quiet period can take up to a minute)

![A conversation in mingle](docs/chat.png)

## What it does

- **Chat:** live messages, typing, sent/delivered/read receipts, replies, reactions, pins, edit, delete, photos.
- **Works on bad networks:** messages go to an outbox first. Each has a client-generated id with a unique index in MongoDB, so retries never create duplicates. After a reconnect, the app fetches what it missed.
- **Search:** find any part of a word in your messages and jump to it. Find people by name or username.
- **Accounts:** email verification, password reset, password change, sign out everywhere.
- **Control:** block, mute, report. Blocking is enforced on the server for messages, history, search, presence and typing.
- **Interface:** responsive from 320px, dark and light themes, keyboard friendly, checked with axe.

mingle does **not** have end-to-end encryption, group chats, or push notifications while the app is closed.

## Stack

React 19, React Router, Zustand, Tailwind CSS 4, Vite · Node.js, Express, Socket.IO, Zod · MongoDB with Mongoose · Cloudinary · Brevo or Resend · Playwright, Node test runner, GitHub Actions, Docker

```mermaid
flowchart LR
  Browser[React + Zustand] -->|HTTP with cookies| API[Express]
  Browser <-->|Socket.IO| WS[Socket server]
  API --> Mongo[(MongoDB)]
  WS --> Mongo
  API -->|new message| WS
  API --> Cloudinary
  API --> Email[Brevo or Resend]
```

## Design decisions

**Sessions.** The access token is a 15-minute JWT and the refresh token is a random value stored only as a hash. Both are HTTP-only cookies. A refresh token is replaced on every use. If an old one shows up more than 30 seconds later, it was probably stolen, so the whole session is revoked. The 30 seconds allow two tabs to refresh at once.

**Startup.** `POST /api/auth/session` always answers 200 with `{ user }` or `{ user: null }`, so visitors cause no errors in the console. The page renders before that answer arrives. The server opens its port before MongoDB connects and holds early requests for up to 8 seconds. A 5xx or network error is never treated as "signed out".

**Signup privacy.** With verification on, signup gives the same answer for new and registered addresses. Confirming an email also asks for the password, so nobody can register your address and wait for you to click the link.

**Chat list.** A `Conversation` document per pair holds the last message, so loading the list does not scan every message. Existing data is converted once at startup.

**Known limit.** Presence and rate limits live in memory, so the app runs as one server. Running several needs the Socket.IO Redis adapter and a shared rate-limit store.

## Run it locally

You need Node.js 22 or newer, and Docker or a local MongoDB.

```bash
npm ci && npm ci --prefix backend && npm ci --prefix frontend
cp backend/.env.example backend/.env.development   # then set JWT_SECRET
npm run dev:db
npm run dev --prefix backend     # terminal 1
npm run dev --prefix frontend    # terminal 2, opens http://localhost:5173
```

Local development reads `.env.development` and never `.env`. Without an email provider, links are printed in the backend terminal.

## Tests

```bash
npm test                 # unit and API tests, against a temporary local database
npm run build && npx playwright install chromium
npm run test:e2e         # real browsers against the production build
npm run lint && npm run format:check
```

Tests refuse to run against a database that is not local. CI runs all of this on every pull request and also builds the Docker image.

## Deploy

One service serves both the API and the frontend. On Render: build with `npm run build`, start with `npm start`, health check path `/health`. Or use the `Dockerfile`, or `docker compose up --build` with a configured `backend/.env`.

| Variable                                                 | Needed                                                            |
| -------------------------------------------------------- | ----------------------------------------------------------------- |
| `NODE_ENV=production`, `MONGO_URI`, `JWT_SECRET`         | Always. The secret needs 32 or more characters.                   |
| `EMAIL_FROM` and `BREVO_API_KEY` **or** `RESEND_API_KEY` | While `EMAIL_VERIFICATION_REQUIRED` is on (the default).          |
| `CLIENT_URL`                                             | The public address. On Render it falls back to the service's URL. |
| `CLOUDINARY_*`                                           | For photos.                                                       |
| `ARCJET_KEY`                                             | Optional bot detection.                                           |

**Email.** `onboarding@resend.dev` only delivers to the owner of the Resend account. For everyone else, verify a domain in Resend, or verify a single sender address in Brevo. Render's free plan blocks SMTP ports, so both are called over HTTPS.

**Cold starts.** Render's free plan stops the server after 15 quiet minutes. A service worker opens the app from the browser meanwhile, and an uptime monitor on `/health` keeps the server awake. [DEPLOY_NOTES.md](DEPLOY_NOTES.md) explains the setup and the limits.

**Separate frontend.** The frontend can go on Vercel, Netlify or Cloudflare Pages with `VITE_API_URL` set, and `CLIENT_URL` on the API. Use subdomains of one domain, such as `app.example.com` and `api.example.com`. On unrelated domains you would need `COOKIE_SAME_SITE=none`, and Safari blocks those cookies.

## Project layout

```text
backend/src/   app.js (HTTP), socket.js (live events), server.js (startup)
               routes → controllers → models, shared code in lib
backend/test/  unit and api tests
frontend/src/  pages, components, store (Zustand), hooks, lib, styles
e2e/           Playwright tests
```
