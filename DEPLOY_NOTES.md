# Deploy notes

The app runs as one free web service on Render: https://ghub-chatify-app.onrender.com. Every push to `main` deploys it.

## Why it can be slow

Render stops a free web service after 15 minutes without a request. The next visitor waits about a minute, and sees Render's own loading page meanwhile. Three things help:

1. **An uptime monitor** keeps the server awake. This is the most important one, because it also helps people who visit for the first time.
2. **A GitHub Action** (`.github/workflows/keep-awake.yml`) does the same as a backup. GitHub can delay or skip scheduled runs, and in a public repository it turns them off after 60 days without activity. Turn it on again under Actions → Keep awake.
3. **A service worker** (`frontend/src/sw.js`) saves the app in the browser. From the second visit on, the page opens at once even while the server sleeps, and says that the server is waking up. After a deploy, returning visitors see the new version on their second page load.

## Health endpoints

| Address           | Answers                                                     | Use it for                      |
| ----------------- | ----------------------------------------------------------- | ------------------------------- |
| `GET /health`     | Always `200 {"ok":true}`. Does not touch the database.      | Uptime monitors, Render         |
| `GET /api/health` | `200` when the database is connected, `503` when it is not. | Finding out why chat is failing |

## Set up UptimeRobot (free, once)

1. Make an account at https://uptimerobot.com. The free plan has 50 monitors and a 5-minute interval, and needs no card.
2. Choose **New monitor**, type **HTTP(s)**.
3. URL: `https://ghub-chatify-app.onrender.com/health`
4. Interval: **5 minutes**. Save.

## Limits to know about

Checked on 26 December 2026 in [Render's docs](https://render.com/docs/free). Free plans change, so check again if something stops working.

- A workspace gets 750 free instance hours a month, shared by all its free services. One service that is always awake uses up to 744. **With a second free service that is awake a lot, the hours run out, and Render suspends every free service until the next month.**
- Render may restart a free service at any time, so a short wait is still possible.
- Render's page does not say whether keeping a free service awake with a monitor is allowed. It does say that a service can be suspended for an uncommonly high volume of traffic that it starts itself.
- A paid instance does not sleep. That is the only complete fix.
