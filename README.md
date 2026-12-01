# Puzzle Peaks

A riddle and puzzle game for kids aged 6–12. Players climb a mountain by
solving puzzles, camp by camp, earning stars, coins, ranks and badges.

## What's inside

- **160 puzzles** in 5 camps × 4 levels × 8 puzzles:
  - 🌼 **Meadow** (6–7): everyday riddles, rhymes, picture puzzles
  - 🌲 **Forest** (7–8): wordplay and finish-the-rhyme
  - 🌊 **River** (8–10): anagram tiles, word ladders, spelling, hidden words
  - ⛰️ **Cliffs** (10–11): sequences and lateral thinking
  - 🏔️ **Summit** (11–12+): secret codes with decoder tools, multi-step logic
- **Game layer**: stars (fewer hints = more stars), coins, XP ranks, combo
  bonuses, day streaks, 21 badges, treasure chests, a gear shop, a Daily
  Challenge, a 60-second Speed Climb, read-aloud, sound effects and Pip the
  goat mascot, plus 7 colour themes (Blue Sky, Bubblegum, Ocean Breeze,
  Jungle Leaf, Sunset Glow, Lemon Pop, Starry Night).
- **Fresh Puzzles**: Claude writes brand-new puzzles on demand through a
  Netlify function (needs an API key, see below).
- **Grown-ups panel**: sound on/off, unlock every level, reset progress.

Progress is saved in each player's browser (`localStorage`).

## Files

```
public/                 the whole website (no build step)
  index.html
  app.js                game logic
  styles.css
  puzzles.json          all camps and puzzles
  favicon.svg
netlify/functions/
  generate-puzzles.mjs  Fresh Puzzles (calls the Claude API)
netlify.toml            tells Netlify to publish public/ and where the function is
```

## Deploying on Netlify

The site deploys automatically on every push to `main`. In Netlify's
**Build settings** the build command should be empty and the publish
directory `public` (netlify.toml already sets this).

For Fresh Puzzles, add these in **Site configuration → Environment variables**:

| Variable | |
|---|---|
| `ANTHROPIC_API_KEY` | required |
| `CLAUDE_MODEL` | optional, defaults to `claude-haiku-5-5` |

Without the key, everything else still works and the Fresh Puzzles screen
shows a friendly "not set up yet" message.

## Running it locally

Any static server works, for example:

```bash
npx serve public
# or
python3 -m http.server -d public
```

To try Fresh Puzzles locally too, use the Netlify CLI: `npx netlify dev`.

## Editing puzzles

Puzzles live in `public/puzzles.json`. Each one has an `id`, `camp`, `level`
(1–4), `type`, `prompt`, `answers` (all accepted answers, lower case),
three `hints` and an `explanation`. Type-specific fields:

- `choice`: `options` (the right one must match `answers[0]`)
- `anagram`: `letters` (scrambled)
- `ladder`: `start`, `end`, `rungs` (`[{word, clue}]`, each one letter apart)
- `cipher`: `method` (`caesar`, `atbash`, `a1z26`, `reverse`, `reverse-caesar`),
  `shift`, `code`

Keep 8 puzzles per level.
