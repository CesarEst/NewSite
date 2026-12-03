# Seattle Sky

A Seattle and Mukilteo weather dashboard with a daily forecast-calling game, built to run on Cloudflare's free tier.

> **Status: mock.** Every number on the page is sample data. The live data and shared scores below are planned, not built yet.

## What's on the page

- Current conditions, NWS alerts, "Is the mountain out?" for Rainier, and daylight left
- 24-hour temperature and rain chart, 10-day forecast, wind, air quality, UV, visibility
- Sea-Tac rainfall compared with normal
- Game layer: forecaster rank and XP, daily streak, "Make tomorrow's call" predictions, yesterday's results, a neighborhood league and badges
- "Weather pours": Washington wine picks from Ste. Michelle Wine Estates brands, matched to the forecast (independent picks, not affiliated; 21+)
- Pokémon card of the day: the weather picks a card type (rain → Water, sun → Fire, …) and `/api/card` picks a card from [TCGdex](https://tcgdex.dev/) with its image and market price. This part is live; the page shows a sample card if the API can't be reached.
- City picker (Seattle, Mukilteo), neighborhood picker and °F/°C toggle (saved in the browser)

## Run it locally

Open `public/index.html` in a browser, or serve it with Wrangler:

```sh
npx wrangler dev
```

## Deploy to Cloudflare (free plan)

```sh
npx wrangler login
npx wrangler deploy
```

This deploys `public/` as static assets plus the Worker in `src/worker.js`. Static asset requests are free and unlimited; only `/api/*` calls count toward the 100,000 requests/day free limit.

## Planned stack

| Piece | Choice | Free-tier fit |
| --- | --- | --- |
| Hosting | Workers static assets (`public/`) | Free, unlimited asset requests |
| Weather API | One Worker route, `/api/forecast`, cached about 10 minutes at the edge | Well under the 100,000 requests/day Workers limit |
| Forecast and air quality | [Open-Meteo](https://open-meteo.com/) | Free for non-commercial use, no API key |
| Alerts | [National Weather Service API](https://www.weather.gov/documentation/services-web-api) | Free, no API key |
| Pokémon cards | `/api/card?type=Water` in `src/worker.js`, calling TCGdex, cached 6 hours per type at the edge | Free, no API key |
| Player picks, scores and league | Cloudflare D1 | Free plan database |
