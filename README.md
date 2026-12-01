# Shanhai Archery Game — 《山海猎魂录》

A WeChat mini-game archery adventure inspired by the *Classic of Mountains and Seas* (《山海经》). Hunt mythical beasts across three realms, build your camp, and master the bow.

Kiroween 2026 — Skeleton Crew entry.

## The game

- **Camp** — Green Pine Village （青松村）: gear up, visit the tavern, tea house, herb garden, and roster of heroes. Difficulty gates what is available: Normal hides the blacksmith and talisman pouch; Demon / Hell difficulty unlocks them.
- **Three hunting realms** — Misty Forest （迷雾深林）, Snow Mountain Peak （绝顶雪山）, Shennong Valley （神农幽谷）. 60-second rounds, 60 FPS.
- **Archery feel** — drag to aim (reticle sits 56px above your finger), quick tap shots, 0.34s full-draw heavy shots, and a Focus / Breath-Hold slow-motion steady aim.
- **Bosses** — score 150 to summon the realm guardian (Black Bear King, Golden Eagle King, Giant Savage), break their attacks to win. Score 330 or run out the clock to settle — loot doubles on victory.
- **Progression** — loot, crafting, talismans, hero encounters, and a tea-culture quiz. Pure local storage (`wx.setStorageSync`), no personal data collected, no permissions required.

## Run it

1. Open **WeChat DevTools**, import this directory.
2. The project uses `touristappid` by default — switch to your own mini-program AppID under Details if you want to preview on a real phone.
3. Press **Preview** and scan with WeChat, or use **Compile** to run in the simulator.

Main package is under 0.35 MB (well below the 2.5 MB limit).

## Structure

- `game.js` / `game.json` — game entry
- `core/` — hunt controller, renderer, save contract, release config
- `data/` — data bundles (beasts, loot, tea canon)
- `pkg_loot/` — loot chest, camp modals, slate system
- `pkg_tavern/` — tavern, heroes, encounters
- `subpackages/` — HD art and audio subpackages
- `assets_main/` — main art, background music, sound effects
- `tools/` — build, preview, and gate scripts (not shipped in the game package)

## License

MIT — see [LICENSE](LICENSE).
