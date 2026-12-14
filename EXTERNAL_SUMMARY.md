# External Review Summary — setup

1. `npm install`
2. Add your keys in `.env`:
   - `SERPER_API_KEY` (web search, serper.dev)
   - `GROQ_API_KEY` (fast summaries, console.groq.com/keys)
3. Terminal 1: `npm run server`  (API on :5000 or configured `PORT`)
   Terminal 2: `npm run dev`     (Vite proxies `/api` to backend port)

Without keys the UI shows "Not connected" and no results.
Cached summaries persist for 72 hours in `server/data/summary-cache.json` to conserve API limits and respond immediately on repeat queries.
