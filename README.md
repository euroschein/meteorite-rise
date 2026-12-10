# Meteorite Rise

Dodge meteorites in a climbing rocket. A small, dependency-free browser game: plain HTML, CSS and JavaScript on a canvas. No build step, no backend.

## Play

Deploy it (see below) or run it locally. Any static file server works:

    cd public
    python3 -m http.server 8000     # or: npx serve

Then open http://localhost:8000.

## Controls

- **Move:** Left/Right arrows, A and D, or drag with a mouse or finger
- **Start / resume:** Space, Enter, or tap anywhere on the game (restart after a crash takes about a third of a second)
- **Pause:** P or Esc (also pauses when you leave the tab)

## How it plays

- Speed starts at 1x and rises 0.25x every 100 points, up to 5x.
- **Close calls** build a combo worth up to +5 points each.
- Orbs: cyan star = +10, **green** = shield, **purple** = slow time, **pink** = magnet that pulls in stars.
- Obstacles get nastier as you climb: meteorites, satellites, UFOs, comets, and from 300 points **laser gates** with a single gap.
- Zones and meteor showers mark your progress. Rocket styles unlock at 150, 400, 800, 1200 and 2000 best score.

- After each crash the result sheet shows how far you were from your best and from the next rocket unlock, and glows when you are within reach.

## Global top 10

The ten best pilots are stored with a Netlify Function and Netlify Blobs (`netlify/functions/leaderboard.mjs`). It needs no database or API key. The function checks names and scores, allows one submission per visitor every 8 seconds and keeps one row per name. Scores come from the browser, so treat the board as for fun: a determined cheater can still fake one. Locally use `npx netlify dev` to try it; with a plain static server the board shows as offline.

## Saved data

Best score, your top ten flights, stats, name, rocket style and sound setting are kept in your browser's `localStorage` (key `meteorite-rise-v5`). Nothing is sent anywhere. Clearing site data resets it, or use "Reset saved data" in the game.

## Deploy to Netlify

1. Push this repo to GitHub.
2. In Netlify choose **Add new site → Import an existing project**, pick the repo.
3. Leave the build command empty. `netlify.toml` already sets the publish directory to `public`.

Or drag the `public` folder onto https://app.netlify.com/drop.

## Project layout

    public/
      index.html          page and UI
      css/style.css
      js/game.js          all game logic
      sw.js               offline cache (network first)
      manifest.webmanifest, favicon.svg
    netlify/functions/    global leaderboard function
    package.json          dependency for the function (@netlify/blobs)
    netlify.toml          publish dir, functions dir, security headers

Tuning knobs (`STEP`, `GAIN`, `MAX`, `SKINS`, `ZONES`) are near the top of the game section in `public/js/game.js`.

## License

MIT, see [LICENSE](LICENSE).
