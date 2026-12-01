# Shanhai Archery Game — 《山海猎魂录》

A WeChat mini-game archery RPG inspired by the *Classic of Mountains and Seas* (《山海经》). Hunt mythical beasts across four acts, defeat realm guardians, climb a 50-floor tower, and gear up a ten-slot character.

Kiroween 2026 — Skeleton Crew entry. Current version: `2.0.0` (`core/ReleaseConfig.js`).

## The game

- **Camp → hunt loop**: the game switches between a camp view and a hunt view (`ui.viewMode` in `game.js`). Camp panels include the blacksmith, Ghost Market appraiser, and Kunlun Cube. The tavern lives in the `pkg_tavern` subpackage.
- **Four acts** (`data/scenes_3acts.json`):

  | Act | Guardian |
  | --- | --- |
  | 青松迷雾林 `forest_mist` | 玄铁黑熊王 `iron_bear_king` |
  | 北冥玄冰原 `snow_peak` | 苍穹金雕王 `sky_eagle_king` |
  | 云梦巫沼泽 `shennong_gorge` | 赤焰雪怪王 `flame_yeti_king` |
  | 昆仑赤焰渊 `kunlun_abyss` | 混沌吞天兽 `chaos_devourer_beast` |

  On normal difficulty each act unlocks after you defeat the previous guardian. A hidden Kui Ox Valley (夔牛秘境) opens later in progression.
- **Archery feel**: drag to aim, quick tap shots, a 0.34 s full draw (shortened by gear), and a Focus slow motion at 0.55× time that drains Qi.
- **Rounds**: 60 seconds. Reaching 150 points summons the guardian. Finishing a round with 330 or more points doubles the materials you keep.
- **Difficulty**: 凡境 normal (levels 1–27), 劫境 nightmare (28–46), 绝境 hell (47–60).
- **Progression**: level cap 60 with 5 attribute points per level, four elemental resistances, a ten-slot equipment slate, and a martial skill tree.
- **Tower (通天塔)**: 50 floors, 60 seconds per floor, 3 runs per day.
- **Story**: 5 acts and 15 quests with button-only dialogue choices and 10 named characters.
- **Privacy**: local storage only (`wx.setStorageSync`), no text input, no personal data collected. With `AUDIT_SAFE_MODE` on, no real ads are shown; players get 3 free assists per day instead.

Optional systems (mining, alchemy, willow archery, daily lots) exist in code but are switched off by `ReleaseConfig.MVP_FEATURES`.

## Run it

1. Open **WeChat DevTools** and import this directory. It is a Mini Game project (`compileType: "game"`).
2. The project uses `touristappid` by default. To preview on a phone, switch to your own AppID under Details.
3. Press **Compile** to run in the simulator, or **Preview** and scan with WeChat.

Package budget: the main package measures about 2.35 MB, under the 2400 KB project limit and WeChat's 4 MB hard limit. Each of `pkg_loot`, `pkg_tavern` and `pkg_audio` stays under 2 MB. Dev folders (`tools/`, `tests/`, `docs/`, `operations/`, `.kiro/`, raw art and `data/*.json`) are excluded through `packOptions.ignore` in `project.config.json`.

## Structure

- `game.js` / `game.json`: game entry and subpackage declarations
- `core/`: hunt controller, ballistics, boss AI, tower, save contract, audio, platform adapter, release config
- `data/`: JSON source tables. `data/DataBundle.js` is generated from them by `python -B tools/sync_data_bundle.py` and is the only data file shipped.
- `pkg_loot/`: ten-slot slate, loot catalog, blacksmith, Kunlun Cube, Ghost Market, Kui Ox Valley, tower leaderboard, camp panels (subpackage)
- `pkg_tavern/`: tavern and voice sprites (subpackage)
- `subpackages/pkg_art_hd`, `subpackages/pkg_audio`: HD art and extra music (subpackages)
- `assets_main/`: main-package art, music and sound effects
- `tools/`: build, gate, test and browser-preview scripts (not shipped)
- `.kiro/`: Kiro steering and spec documents

## Tests

```bash
node --no-warnings tests/verify_v2_shanhai_loot_and_balance.js
node tools/test_shanhai_fusion_upgrade.js
node tools/test_melee_combat_vfx.js
node tools/test_diablo_vfx_kernel.js
python -B tools/scan_wx_privacy_api.py
```

Some older scripts in `tools/` still assert V1 behaviour (30-level cap, old camp buildings). See `.kiro/steering/tech.md` for the list.

## License

MIT — see [LICENSE](LICENSE).
