# Merge Drop

_A deep-sea merge-drop game._

**Play it: https://zach-shirley.github.io/lumen-deep/** · also in the [Foundry Arcade](https://foundry-arcade.vercel.app), where it installs as an app and plays offline.

A dark, glowing merge-drop physics game. Drop bioluminescent sea creatures into the tank. When two of the same kind touch, they evolve into the next one, from Plankton all the way up to the Leviathan. Chain merges for combo multipliers. If the pile stays above the red line, the abyss overflows.

**The food chain:** Plankton → Jelly → Shrimp → Lanternfish → Puffer → Ray → Angler → Squid → Nautilus → Whale → Leviathan. Two Leviathans fuse for a huge bonus.

## Controls

- **Move:** mouse, finger, or `←` `→` / `A` `D`
- **Swap:** tap the Next box, or `W` / `X` / `Tab` (once per drop)
- **Surge:** merge to charge the Surge bar; when it glows, tap it or press `Q` to pop every small creature
- **Drop:** click, release your finger, `Space`, `↓` or `Enter`
- `P` / `Esc` pause, `M` mute, `R` restart

Score and your best score are saved on your device. Merges within about a second of each other build a chain: each link adds 50% to the points.

## Modes and extras

- **Dive in:** classic endless mode.
- **Zen:** no game over and no timer. When the pile reaches the line, a gentle tide clears the top.
- **Collection log:** a card for every creature with lore, plus how many you've made.
- **Rush:** 90-second score attack; chains of 3 or more add 3 seconds. Own best score.
- **Daily Dive:** the same drop sequence for everyone on a given date, with its own best score and a copy-your-result button.
- **Creature discovery:** the title screen's food chain fills in as you reach each creature for the first time (saved on your device).
- **Juice:** shockwave rings, particle bursts, a combo timer bar, screen shake and zoom pulses, haptics on phones.

## What's inside

- Real 2D rigid-body physics with [matter-js](https://brm.io/matter-js/) (MIT).
- All art is drawn in code (canvas): no image files, no copyrighted characters.
- All music and sound is generated in code with Web Audio: nothing to license.
- Installable PWA with offline play.

## Run it

```
npm install
npm run dev      # http://127.0.0.1:5361
npm test
npm run build
```

`BASE_PATH` sets the public base path, for self-hosting under a folder, e.g. `BASE_PATH=/play/lumen-deep/ npm run build`. The default `./` works from any folder.

All rights reserved; source is public to read.
