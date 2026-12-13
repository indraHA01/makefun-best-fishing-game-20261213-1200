[![make.fun](https://make.fun/badge/best-fishing-game-20261213-1200.svg)](https://make.fun/bounty/best-fishing-game-20261213-1200)
[![rank](https://make.fun/badge/best-fishing-game-20261213-1200/indraHA01/makefun-best-fishing-game-20261213-1200/rank.svg)](https://make.fun/bounty/best-fishing-game-20261213-1200)
[![reward](https://make.fun/badge/best-fishing-game-20261213-1200/indraHA01/makefun-best-fishing-game-20261213-1200/reward.svg)](https://make.fun/bounty/best-fishing-game-20261213-1200)

# LANTERN TIDE — the night-market fishing game

**LANTERN TIDE** is an original fishing game built for the [make.fun](https://make.fun/bounty/best-fishing-game-20261213-1200) **best-fishing-game-20261213-1200** bounty ("Make the best fishing game"). It plays offline in desktop Chrome from static files — no build step, no network request, no library. Every pixel is drawn in code and every sound is synthesized with WebAudio.

You fish from a lantern-strung pier in a little archipelago harbour while the evening market wakes up behind you. One day runs from golden dusk (17:40) through violet twilight to lantern-lit night and the last ferry bell at 22:00 — and the fish change with the light.

## How it plays

- **Cast with intent.** Hold to charge the cast (a dotted arc previews the throw), release to send the firefly lure out. Farther casts reach rarer water; aim with ↑/↓ or the mouse.
- **Read the bobber.** Curious silhouettes circle the glowing lure, teasing nibbles dip the bobber, then the real bite slams it under with a shrinking strike ring. Strike in the first slice for a **perfect hook** — combo up, prices up, fish starts tired.
- **Fight the line, not a health bar.** A hooked fish alternates resting and running. Reel while it rests; ease off while it runs or the tension meter climbs into the red and the line snaps. Rod and silk-line upgrades change how that fight feels.
- **12 species, one legend.** Glass Sardine to Golden Arowana to *The Lantern Leviathan*, each with its own colours, weight range, strength and the hour it rises. Rare fish only come up after dark, drawn to your paper lantern.
- **The day is worth something.** Every catch is weighed, counted and entered in the log with the time it was landed. At the night-market stall (B) you sell the basket and spend coins on four upgrade lines — Bamboo Rod, Silk Line, Paper Lantern, Firefly Lure — then fish the next dusk richer.
- **A living harbour.** Sinking sun, rising crescent moon, a sweeping lighthouse beam, lantern boats, gulls, market stalls, reflections on the water, splash particles — and a synthesized soundscape: harbour wash, cast whoosh, bite alarm, reel clicks, line strain, catch chimes and the ferry bell.

## Controls

| Input | Action |
|---|---|
| Hold + release mouse / SPACE | Charge and cast |
| ↑ / ↓ or mouse height | Aim the cast |
| Click / SPACE on the **!** | Strike |
| Hold mouse / SPACE | Reel (release to ease tension) |
| B | Night market & catch log |
| ↑↓ + ENTER in market | Choose / buy / sell |
| M | Mute |

## Run it

Serve `game/` with any static server and open `index.html`, or just open the file in desktop Chrome. Screenshot scenes: `?shot=title|fight|catch|shop&seed=1`.

`node main.ts` (Node 22) copies `game/` + `screenshots/` to `/output` (or `$MAKEFUN_OUTPUT_DIR`) and writes `dossier.json` with the vendored make.fun library.

## License

MIT — see [LICENSE](LICENSE).
