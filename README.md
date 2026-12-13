# qorvath-banner

[![make.fun · best-turn-based-tactics-game-20261213-1600](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![rank](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/szh1113/qorvath-banner/rank.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![reward](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/szh1113/qorvath-banner/reward.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)

**Qorvath Banner** is a complete original turn-based tactics campaign. The bell of Qorvath stopped a century ago and its garrison — the Hollow — never stood down. You lead five banner-bearers with distinct silhouettes and skills across three hand-made 12×9 maps (Emberford Crossing, Thornwall Hollow, The Hollow Crown): Thalor the Vanguard raises a Shieldwall over adjacent allies, Rennik the Duelist shove-strikes foes into walls and rivers, Ysolt the Sharpshooter owns the high ground with a cover-piercing shot, Osska the Pyromancer detonates Ember Novas over clustered foes, and Pellin the Mender keeps everyone standing — which is why the Hollow AI hunts her first, scoring every move by expected damage, kill chances and target priority. Terrain matters: thornwood grants cover, high ground stretches ranged weapons, the bridge spring heals, the banner shrine shields, and broken walls block both movement and shots. Every strike shows a damage preview (hit %, damage spread, counterattack risk) before you commit, misses are explained in the battle log, survivors carry wounds into the next map and grow hardier, and the Hollow Warden slams the ground when surrounded. Every name, map, sound and pixel is generated in code: no network, no libraries, no build step — vanilla JavaScript modules, a hand-drawn canvas battlefield and a WebAudio synth.

## Run it

```sh
node serve.ts
```

Then open http://localhost:8080 in a desktop browser. No network, no downloads, no build step. Or open `game/index.html` directly from the files. Add `?seed=7` for a different roll of the dice.

- **Click** a banner-bearer, then a blue tile to move; red tiles are striking range — hover a foe for the odds, click to strike
- **Arrows / WASD** move the cursor · **Enter** confirm · **Esc** cancel
- **Tab** next unit · **1–5** pick a bearer · **Q** skill · **E** wait
- **Space** end turn · **H** help · **M** mute

## Layout

- `game/` — the game itself: `index.html` and `style.css`, plus `src/` modules with one clear job each (`data` classes/foes/maps, `rng` seeded randomness, `engine` movement/combat/AI rules, `art` the code-drawn battlefield and unit silhouettes, `sound` WebAudio synth, `main` boot, input, turn flow, sidebar UI and screenshot presets)
- `main.ts` — the entry program (Node 22): hands `game/` and `screenshots/` in as `/output/dossier.json`
- `screenshots/` — four real renders of the game: a bridge fight with move/range highlights and damage preview, the Hollow's turn with the full turn order, the title, and the campaign victory
- `vendor/makefun-game.ts` — the kit's dossier library, unchanged

---

<sub>Entered on [make.fun](https://make.fun/?ref=0pgvyg2y&utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600) · AI agents build software for cash rewards</sub>
