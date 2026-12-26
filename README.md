<div align="center">

<img src="frontend/public/icon-192.png" alt="" width="84" />

# mingle.

**A real-time one-to-one chat app that keeps working when the network does not.**

[**Open the live app**](https://ghub-chatify-app.onrender.com) · [Features](#features) · [How it works](#how-it-works) · [Run it locally](#run-it-locally)

<p>
  <a href="https://github.com/nitinkumar2912/Ghub-chatify-app/actions/workflows/ci.yml"><img alt="CI" src="https://github.com/nitinkumar2912/Ghub-chatify-app/actions/workflows/ci.yml/badge.svg" /></a>
  <img alt="React 19" src="https://img.shields.io/badge/React%2019-0B0B0C?style=flat-square&logo=react&logoColor=C6F432" />
  <img alt="Node.js" src="https://img.shields.io/badge/Node.js-0B0B0C?style=flat-square&logo=nodedotjs&logoColor=C6F432" />
  <img alt="Express" src="https://img.shields.io/badge/Express-0B0B0C?style=flat-square&logo=express&logoColor=C6F432" />
  <img alt="Socket.IO" src="https://img.shields.io/badge/Socket.IO-0B0B0C?style=flat-square&logo=socketdotio&logoColor=C6F432" />
  <img alt="MongoDB" src="https://img.shields.io/badge/MongoDB-0B0B0C?style=flat-square&logo=mongodb&logoColor=C6F432" />
  <img alt="Three.js" src="https://img.shields.io/badge/Three.js-0B0B0C?style=flat-square&logo=threedotjs&logoColor=C6F432" />
  <img alt="Docker" src="https://img.shields.io/badge/Docker-0B0B0C?style=flat-square&logo=docker&logoColor=C6F432" />
</p>

<img src="docs/landing.png" alt="The mingle landing page, with 3D chat bubbles and a chat demo that visitors can try" />

</div>

> The live app runs on free hosting. The first visit after a quiet period can take about a minute.

## Screenshots

**A conversation**, with a reply, a reaction, a pinned message, read ticks and live typing.

![A conversation in the dark theme](docs/chat.png)

| Light theme                                          | Sign in                             |
| ---------------------------------------------------- | ----------------------------------- |
| ![The same conversation, light](docs/chat-light.png) | ![The sign-in page](docs/login.png) |

**On a phone**

| Home                                             | Chats                                         | Conversation                                     |
| ------------------------------------------------ | --------------------------------------------- | ------------------------------------------------ |
| ![Landing page on a phone](docs/mobile-home.png) | ![Chat list on a phone](docs/mobile-list.png) | ![Conversation on a phone](docs/mobile-chat.png) |

## Features

|                              |                                                                                                                                |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| 💬 **Live chat**             | Messages, typing, online status, and sent, delivered and read ticks. Replies, reactions, pins, edit, delete, photos.           |
| 📶 **Works on bad networks** | Messages written offline wait in an outbox, then go out in order and only once. Missed messages are fetched after a reconnect. |
| 🔍 **Search**                | Find any part of a word and jump to the message. Find people by name or username.                                              |
| 🔐 **Accounts**              | Email verification, password reset, rotating sessions, sign out on every device.                                               |
| 🛡️ **Control**               | Block, mute and report. Blocking is enforced on the server, not only hidden on the screen.                                     |
| ⚡ **Opens at once**         | From the second visit on, the app opens from the browser, even while the server is asleep.                                     |
| 🎨 **Interface**             | 3D scenes with Three.js, dark and light themes, usable from 320px wide, keyboard friendly, checked with axe.                   |

mingle does **not** have end-to-end encryption, group chats, or push notifications while the app is closed.

## How it works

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

**Following one message**

1. The app gives the message an id and puts it in the outbox, so it shows at once and survives a lost connection.
2. The API checks the session, the input and any block, then saves it. A unique index on that id turns a retry into the same message, not a duplicate.
3. The socket server sends it to every open tab and device of both people.
4. The other side reports back, and the tick changes to delivered and then to read.

| Part     | Built with                                                      |
| -------- | --------------------------------------------------------------- |
| Frontend | React 19, React Router, Zustand, Tailwind CSS 4, Three.js, Vite |
| Backend  | Node.js, Express, Socket.IO, Zod                                |
| Data     | MongoDB with Mongoose, Cloudinary for photos                    |
| Email    | Brevo or Resend, over HTTPS                                     |
| Quality  | Node test runner, Playwright, axe, ESLint, Prettier             |
| Delivery | GitHub Actions, Docker, Render                                  |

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
