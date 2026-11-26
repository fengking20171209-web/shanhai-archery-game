// Auto-synced from data/*.json for WeChat MiniProgram runtime compatibility
module.exports = {
  "scenes": {
    "schemaVersion": "1.0.0",
    "rules": {
      "roundDurationSec": 60,
      "bossSpawnScore": 150,
      "doubleHarvestScore": 330,
      "worldBossSpawnScore": 280,
      "bossCounterTimePenaltySec": 4.0,
      "focusBulletTimeScale": 0.55,
      "focusQiDrainPerSec": 22,
      "naturalQiRegenPerSec": 9,
      "crosshairFingerOffsetY": 0,
      "fullDrawSec": 0.34,
      "critMultiplier": 2.2
    },
    "stageTiers": [
      {
        "id": "novice_1_5",
        "minStage": 1,
        "maxStage": 5,
        "label": "初入山海",
        "speedScale": 0.58,
        "heavySpeedMult": 0.9,
        "agileSpeedMult": 1.0,
        "spawnIntervalMinSec": 2.2,
        "spawnIntervalMaxSec": 3.0,
        "maxConcurrentMonsters": 3,
        "entryPauseMinSec": 0.6,
        "entryPauseMaxSec": 0.8,
        "windScale": 0.0,
        "gravityScale": 0.0,
        "swayScale": 0.0
      },
      {
        "id": "advanced_6_20",
        "minStage": 6,
        "maxStage": 20,
        "label": "山林进阶",
        "speedScale": 0.72,
        "heavySpeedMult": 0.82,
        "agileSpeedMult": 1.0,
        "spawnIntervalMinSec": 1.7,
        "spawnIntervalMaxSec": 2.2,
        "maxConcurrentMonsters": 4,
        "entryPauseMinSec": 0.35,
        "entryPauseMaxSec": 0.5,
        "windScale": 0.55,
        "gravityScale": 0.55,
        "swayScale": 0.55
      },
      {
        "id": "master_21_40",
        "minStage": 21,
        "maxStage": 40,
        "label": "荒古高阶",
        "speedScale": 0.88,
        "heavySpeedMult": 0.88,
        "agileSpeedMult": 1.0,
        "spawnIntervalMinSec": 1.35,
        "spawnIntervalMaxSec": 1.75,
        "maxConcurrentMonsters": 4,
        "entryPauseMinSec": 0.25,
        "entryPauseMaxSec": 0.4,
        "windScale": 1.0,
        "gravityScale": 1.0,
        "swayScale": 0.85
      }
    ],
    "acts": [
      {
        "id": "forest_mist",
        "order": 1,
        "name": "第一境·迷雾深林",
        "subtitle": "苍松幽霭 · 丁达尔金辉",
        "desc": "远中近三层古松掩映，林间微风轻拂。满150分惊动镇关首领【玄铁黑熊王】，需在其折线冲锋扑脸前射中胸首红圈破招震退。",
        "recommendedAtk": 16,
        "defaultStage": 1,
        "stageByDifficulty": {
          "normal": 1,
          "nightmare": 8,
          "hell": 22
        },
        "windRange": [
          -0.12,
          0.12
        ],
        "windChangeIntervalSec": 7.5,
        "spawnIntervalSec": 2.5,
        "maxConcurrentMonsters": 3,
        "palette": {
          "skyTop": "#0d1b1e",
          "skyBottom": "#213c38",
          "farRidge": "#162c29",
          "midForest": "#122421",
          "nearGround": "#0b1715",
          "fogColor": "rgba(198, 226, 210, 0.14)",
          "sunBeamColor": "rgba(255, 221, 148, 0.13)",
          "accent": "#8bd4a6"
        },
        "spawnTable": [
          {
            "monsterId": "wild_hare",
            "weight": 26
          },
          {
            "monsterId": "spotted_deer",
            "weight": 22
          },
          {
            "monsterId": "fierce_boar",
            "weight": 20
          },
          {
            "monsterId": "emerald_mingshe",
            "weight": 15
          },
          {
            "monsterId": "high_goose",
            "weight": 11
          },
          {
            "monsterId": "treasure_red_fox",
            "weight": 6
          }
        ],
        "bossId": "iron_bear_king"
      },
      {
        "id": "snow_peak",
        "order": 2,
        "name": "第二境·绝顶雪山",
        "subtitle": "朔风飞雪 · 冰脊寒云",
        "desc": "绝顶狂风实时改变飞箭水平轨迹，留意顶部风向标提前预判。镇关首领【苍穹金雕王】盘旋变线俯冲，射中胸腹红圈可将其震退硬直。",
        "recommendedAtk": 28,
        "defaultStage": 6,
        "stageByDifficulty": {
          "normal": 6,
          "nightmare": 14,
          "hell": 28
        },
        "windRange": [
          -1.45,
          1.45
        ],
        "windChangeIntervalSec": 4.2,
        "spawnIntervalSec": 1.9,
        "maxConcurrentMonsters": 4,
        "palette": {
          "skyTop": "#0e1726",
          "skyBottom": "#2c4361",
          "farRidge": "#3c5678",
          "midForest": "#23364f",
          "nearGround": "#182638",
          "fogColor": "rgba(220, 238, 255, 0.18)",
          "sunBeamColor": "rgba(185, 222, 255, 0.10)",
          "accent": "#9ad0ff"
        },
        "spawnTable": [
          {
            "monsterId": "snow_hare",
            "weight": 24
          },
          {
            "monsterId": "cliff_bharal",
            "weight": 24
          },
          {
            "monsterId": "crimson_bifang",
            "weight": 18
          },
          {
            "monsterId": "high_goose",
            "weight": 16
          },
          {
            "monsterId": "obsidian_stone_elite",
            "weight": 12
          },
          {
            "monsterId": "treasure_red_fox",
            "weight": 6
          }
        ],
        "bossId": "sky_eagle_king"
      },
      {
        "id": "shennong_gorge",
        "order": 3,
        "name": "第三境·神农幽谷",
        "subtitle": "断崖幽雾 · 秘境灵踪",
        "desc": "深谷峭壁暗雾弥漫，山臊木客出没。镇关首领【赤焰雪怪王】被准心锁定超0.9秒会立即侧滚闪避；凶兽境与荒神境下达成高分或震退三境首领后，更可惊醒第四十重终极首领【吞天饕餮】！",
        "recommendedAtk": 40,
        "defaultStage": 15,
        "stageByDifficulty": {
          "normal": 15,
          "nightmare": 26,
          "hell": 36
        },
        "windRange": [
          -0.68,
          0.68
        ],
        "windChangeIntervalSec": 5.0,
        "spawnIntervalSec": 1.5,
        "maxConcurrentMonsters": 4,
        "palette": {
          "skyTop": "#141024",
          "skyBottom": "#2a2342",
          "farRidge": "#221b38",
          "midForest": "#19152b",
          "nearGround": "#100d1c",
          "fogColor": "rgba(176, 152, 232, 0.15)",
          "sunBeamColor": "rgba(255, 174, 108, 0.11)",
          "accent": "#d3a6ff"
        },
        "spawnTable": [
          {
            "monsterId": "nuomask_shansao",
            "weight": 28
          },
          {
            "monsterId": "lantern_muke",
            "weight": 26
          },
          {
            "monsterId": "crimson_bifang",
            "weight": 18
          },
          {
            "monsterId": "lantern_muke_elite",
            "weight": 16
          },
          {
            "monsterId": "treasure_red_fox",
            "weight": 12
          }
        ],
        "bossId": "flame_yeti_king"
      }
    ],
    "monsters": [
      {
        "id": "wild_hare",
        "name": "林间野兔",
        "isElite": false,
        "archetype": "agile",
        "silhouetteType": "hare",
        "hp": 14,
        "armor": 0,
        "speed": 92,
        "score": 18,
        "depthRange": [
          0.32,
          0.72
        ],
        "staySec": 5.2,
        "bodyRadius": 22,
        "weakspotRadius": 10,
        "weakspotOffset": {
          "x": 10,
          "y": -6
        },
        "color": "#a89076",
        "drops": [
          {
            "itemId": "meat_hare",
            "name": "兔肉",
            "chance": 1.0,
            "qty": 1
          }
        ]
      },
      {
        "id": "spotted_deer",
        "name": "梅花灵鹿",
        "isElite": false,
        "archetype": "agile",
        "silhouetteType": "deer",
        "hp": 28,
        "armor": 2,
        "speed": 84,
        "score": 28,
        "depthRange": [
          0.42,
          0.85
        ],
        "staySec": 6.0,
        "bodyRadius": 32,
        "weakspotRadius": 13,
        "weakspotOffset": {
          "x": 14,
          "y": -14
        },
        "color": "#c98b52",
        "drops": [
          {
            "itemId": "meat_deer",
            "name": "极品鹿肉",
            "chance": 0.92,
            "qty": 1
          }
        ]
      },
      {
        "id": "fierce_boar",
        "name": "铁鬃猛山猪",
        "isElite": false,
        "archetype": "heavy",
        "silhouetteType": "boar",
        "hp": 44,
        "armor": 6,
        "speed": 66,
        "score": 32,
        "depthRange": [
          0.3,
          0.68
        ],
        "staySec": 6.8,
        "bodyRadius": 34,
        "weakspotRadius": 12,
        "weakspotOffset": {
          "x": 15,
          "y": -4
        },
        "color": "#5c493e",
        "drops": [
          {
            "itemId": "meat_boar",
            "name": "山猪肉",
            "chance": 1.0,
            "qty": 1
          }
        ]
      },
      {
        "id": "emerald_mingshe",
        "name": "翠翼鸣蛇",
        "isElite": false,
        "archetype": "agile",
        "silhouetteType": "mingshe",
        "hp": 30,
        "armor": 3,
        "speed": 96,
        "score": 34,
        "depthRange": [
          0.38,
          0.82
        ],
        "staySec": 5.6,
        "bodyRadius": 26,
        "weakspotRadius": 11,
        "weakspotOffset": {
          "x": 12,
          "y": -8
        },
        "color": "#45b884",
        "drops": [
          {
            "itemId": "herb_snake_gall",
            "name": "蛇胆",
            "chance": 0.88,
            "qty": 1
          }
        ]
      },
      {
        "id": "high_goose",
        "name": "高空云雁",
        "isElite": false,
        "archetype": "agile",
        "silhouetteType": "bird",
        "hp": 18,
        "armor": 1,
        "speed": 112,
        "score": 26,
        "depthRange": [
          0.65,
          0.95
        ],
        "staySec": 5.0,
        "bodyRadius": 24,
        "weakspotRadius": 11,
        "weakspotOffset": {
          "x": 8,
          "y": -3
        },
        "color": "#cfd8dc",
        "drops": [
          {
            "itemId": "meat_goose",
            "name": "雁肉",
            "chance": 1.0,
            "qty": 1
          }
        ]
      },
      {
        "id": "snow_hare",
        "name": "寒原雪兔",
        "isElite": false,
        "archetype": "agile",
        "silhouetteType": "hare",
        "hp": 22,
        "armor": 2,
        "speed": 105,
        "score": 22,
        "depthRange": [
          0.34,
          0.75
        ],
        "staySec": 5.0,
        "bodyRadius": 22,
        "weakspotRadius": 10,
        "weakspotOffset": {
          "x": 10,
          "y": -6
        },
        "color": "#e6eff7",
        "drops": [
          {
            "itemId": "meat_hare",
            "name": "兔肉",
            "chance": 1.0,
            "qty": 2
          }
        ]
      },
      {
        "id": "cliff_bharal",
        "name": "冰脊岩羊",
        "isElite": false,
        "archetype": "heavy",
        "silhouetteType": "deer",
        "hp": 46,
        "armor": 7,
        "speed": 80,
        "score": 34,
        "depthRange": [
          0.45,
          0.86
        ],
        "staySec": 6.2,
        "bodyRadius": 33,
        "weakspotRadius": 13,
        "weakspotOffset": {
          "x": 13,
          "y": -13
        },
        "color": "#9eb0c2",
        "drops": [
          {
            "itemId": "meat_deer",
            "name": "极品鹿肉",
            "chance": 0.95,
            "qty": 1
          }
        ]
      },
      {
        "id": "crimson_bifang",
        "name": "赤羽毕方",
        "isElite": false,
        "archetype": "agile",
        "silhouetteType": "bifang",
        "hp": 42,
        "armor": 5,
        "speed": 104,
        "score": 38,
        "depthRange": [
          0.52,
          0.9
        ],
        "staySec": 5.5,
        "bodyRadius": 28,
        "weakspotRadius": 12,
        "weakspotOffset": {
          "x": 9,
          "y": -8
        },
        "color": "#e85d44",
        "drops": [
          {
            "itemId": "meat_goose",
            "name": "雁肉",
            "chance": 0.9,
            "qty": 1
          },
          {
            "itemId": "herb_snake_gall",
            "name": "蛇胆",
            "chance": 0.55,
            "qty": 1
          }
        ]
      },
      {
        "id": "nuomask_shansao",
        "name": "傩面山臊",
        "isElite": false,
        "archetype": "agile",
        "silhouetteType": "shansao",
        "hp": 54,
        "armor": 9,
        "speed": 88,
        "score": 36,
        "depthRange": [
          0.35,
          0.78
        ],
        "staySec": 6.0,
        "bodyRadius": 30,
        "weakspotRadius": 12,
        "weakspotOffset": {
          "x": 0,
          "y": -14
        },
        "color": "#9c6b4e",
        "drops": [
          {
            "itemId": "meat_boar",
            "name": "山猪肉",
            "chance": 1.0,
            "qty": 2
          }
        ]
      },
      {
        "id": "lantern_muke",
        "name": "灯笼木客",
        "isElite": false,
        "archetype": "heavy",
        "silhouetteType": "muke",
        "hp": 58,
        "armor": 10,
        "speed": 74,
        "score": 38,
        "depthRange": [
          0.4,
          0.82
        ],
        "staySec": 6.4,
        "bodyRadius": 30,
        "weakspotRadius": 12,
        "weakspotOffset": {
          "x": 12,
          "y": -12
        },
        "color": "#5ea880",
        "drops": [
          {
            "itemId": "herb_snake_gall",
            "name": "蛇胆",
            "chance": 0.9,
            "qty": 1
          }
        ]
      },
      {
        "id": "lantern_muke_elite",
        "name": "精英·青灯老木客",
        "isElite": true,
        "archetype": "heavy",
        "silhouetteType": "muke",
        "hp": 115,
        "armor": 14,
        "speed": 70,
        "score": 68,
        "depthRange": [
          0.38,
          0.74
        ],
        "staySec": 8.2,
        "bodyRadius": 36,
        "weakspotRadius": 14,
        "weakspotOffset": {
          "x": 14,
          "y": -14
        },
        "color": "#4be39b",
        "drops": [
          {
            "itemId": "herb_snake_gall",
            "name": "蛇胆",
            "chance": 1.0,
            "qty": 2
          }
        ]
      },
      {
        "id": "obsidian_stone_elite",
        "name": "精英·玄角石魁",
        "isElite": true,
        "archetype": "heavy",
        "silhouetteType": "stone_golem",
        "hp": 135,
        "armor": 18,
        "speed": 52,
        "score": 72,
        "depthRange": [
          0.34,
          0.66
        ],
        "staySec": 9.0,
        "bodyRadius": 40,
        "weakspotRadius": 14,
        "weakspotOffset": {
          "x": 0,
          "y": -15
        },
        "color": "#7b93b0",
        "drops": [
          {
            "itemId": "meat_deer",
            "name": "极品鹿肉",
            "chance": 1.0,
            "qty": 2
          }
        ]
      },
      {
        "id": "treasure_red_fox",
        "name": "奇珍·招财赤狸",
        "isElite": true,
        "archetype": "agile",
        "silhouetteType": "red_fox",
        "hp": 76,
        "armor": 6,
        "speed": 116,
        "score": 80,
        "depthRange": [
          0.36,
          0.76
        ],
        "staySec": 6.8,
        "bodyRadius": 28,
        "weakspotRadius": 13,
        "weakspotOffset": {
          "x": 11,
          "y": -9
        },
        "color": "#ff8533",
        "drops": [
          {
            "itemId": "meat_deer",
            "name": "极品鹿肉",
            "chance": 1.0,
            "qty": 1
          },
          {
            "itemId": "herb_snake_gall",
            "name": "蛇胆",
            "chance": 0.85,
            "qty": 1
          }
        ]
      }
    ],
    "bosses": [
      {
        "id": "iron_bear_king",
        "actId": "forest_mist",
        "name": "玄铁黑熊王",
        "title": "迷雾深林镇关首领",
        "aiPattern": "bear_zigzag_pounce",
        "hp": 295,
        "armor": 10,
        "speed": 72,
        "score": 190,
        "bodyRadius": 56,
        "weakspotRadius": 19,
        "enrageThreshold": 0.5,
        "telegraphDurationSec": 3.6,
        "breakHitsRequired": 2,
        "staggerDurationSec": 2.8,
        "preferredUniqueId": "u_chuanyun_bow",
        "color": "#3d2d24",
        "accentColor": "#e8a85a",
        "guaranteedDrops": [
          {
            "itemId": "meat_boss_paw",
            "name": "熊掌",
            "qty": 1
          },
          {
            "itemId": "herb_bear_gall",
            "name": "熊胆",
            "qty": 1
          }
        ]
      },
      {
        "id": "sky_eagle_king",
        "actId": "snow_peak",
        "name": "苍穹金雕王",
        "title": "绝顶雪山镇关首领",
        "aiPattern": "eagle_wind_dive",
        "hp": 430,
        "armor": 13,
        "speed": 108,
        "score": 210,
        "bodyRadius": 50,
        "weakspotRadius": 18,
        "enrageThreshold": 0.5,
        "telegraphDurationSec": 3.3,
        "breakHitsRequired": 1,
        "staggerDurationSec": 3.0,
        "preferredUniqueId": "u_luori_crossbow",
        "color": "#d4a94e",
        "accentColor": "#fff0b3",
        "guaranteedDrops": [
          {
            "itemId": "meat_boss_wing",
            "name": "雕翅",
            "qty": 1
          },
          {
            "itemId": "herb_bear_gall",
            "name": "熊胆",
            "qty": 1
          }
        ]
      },
      {
        "id": "flame_yeti_king",
        "actId": "shennong_gorge",
        "name": "赤焰雪怪王",
        "title": "神农幽谷镇关首领",
        "aiPattern": "yeti_evade_boulder",
        "hp": 520,
        "armor": 16,
        "speed": 86,
        "score": 240,
        "bodyRadius": 54,
        "weakspotRadius": 18,
        "enrageThreshold": 0.5,
        "aimLockEvadeSec": 0.9,
        "evadeCooldownSec": 2.4,
        "boulderFlightSec": 2.9,
        "staggerDurationSec": 2.7,
        "preferredUniqueId": "u_qiongqi_quiver",
        "color": "#7a3228",
        "accentColor": "#ff6a33",
        "guaranteedDrops": [
          {
            "itemId": "meat_boss_prime",
            "name": "首领异兽肉",
            "qty": 1
          },
          {
            "itemId": "herb_bear_gall",
            "name": "熊胆",
            "qty": 1
          }
        ]
      },
      {
        "id": "taotie_world_boss",
        "actId": "shennong_gorge",
        "unlockLevel": 40,
        "rankLabel": "第40重",
        "name": "吞天饕餮",
        "title": "第40重·荒古终极首领",
        "aiPattern": "taotie_tri_phase",
        "hp": 740,
        "armor": 18,
        "speed": 98,
        "score": 360,
        "bonusBossMF": 85,
        "bodyRadius": 60,
        "weakspotRadius": 19,
        "enrageThreshold": 0.33,
        "telegraphDurationSec": 3.5,
        "breakHitsRequired": 2,
        "staggerDurationSec": 3.0,
        "preferredUniqueId": "u_qingqiu_ring",
        "color": "#2b193d",
        "accentColor": "#ff9f43",
        "guaranteedDrops": [
          {
            "itemId": "meat_boss_prime",
            "name": "首领异兽肉",
            "qty": 2
          },
          {
            "itemId": "herb_bear_gall",
            "name": "熊胆",
            "qty": 1
          },
          {
            "itemId": "bait_beast_king",
            "name": "荒古兽王浓腥饵",
            "qty": 1
          }
        ]
      }
    ],
    "futureBosses": [
      {
        "id": "taotie_world_boss",
        "unlockLevel": 40,
        "name": "吞天饕餮",
        "phases": [
          "gale_charge",
          "vortex_arrow_pull",
          "enraged_barrage"
        ],
        "status": "active_v1"
      }
    ],
    "bestiaryLore": [
      {
        "id": "wild_hare",
        "name": "林间野兔",
        "categoryLabel": "山林走兽",
        "realmName": "第一境·迷雾深林",
        "dropDesc": "兔肉（可售予郑庖丁或炙制听风鱼干）",
        "weakspotDesc": "耳根与前胸交汇处，轻矢快射即可一击猎获",
        "classicLore": "考据《本草》山林篇：野兔性机敏善窜，常隐于苍松乱草之间，闻弓弦微响便纵跃数丈，乃新晋猎手磨炼听风快射之良伴。"
      },
      {
        "id": "spotted_deer",
        "name": "梅花灵鹿",
        "categoryLabel": "瑞泽山珍",
        "realmName": "第一境·迷雾深林",
        "dropDesc": "极品鹿肉（御膳冰窖上等山珍，亦可制龙门寻珍鱼干）",
        "weakspotDesc": "修长颈侧气脉处，宜趁其驻足回首时满弦平射",
        "classicLore": "考据《述异记》：千年苍松之下多栖梅花灵鹿，饮林间晨露而生，其肉纹理如霜雪，入膳最能温补猎家气力。"
      },
      {
        "id": "fierce_boar",
        "name": "铁鬃猛山猪",
        "categoryLabel": "厚甲凶禽猛兽",
        "realmName": "第一境·迷雾深林",
        "dropDesc": "山猪肉（可交由郑庖丁操刀解兽或熏制破甲鱼干）",
        "weakspotDesc": "前肩甲缝气门，需蓄满弓弦以破甲劲矢贯入",
        "classicLore": "考据《山海经·中山经》：山彘毫如铁针，常以松脂泥沙涂抹厚皮结成硬甲，寻常轻箭难伤分毫，唯点破肩井筋结方能一矢建功。"
      },
      {
        "id": "emerald_mingshe",
        "name": "翠翼鸣蛇",
        "categoryLabel": "山海异鳞",
        "realmName": "第一境·迷雾深林",
        "dropDesc": "蛇胆（服食永久提升丹田内力上限，或揉制碧鳞钓饵）",
        "weakspotDesc": "双翼之下七寸丹腑，游走呈蛇行波折需提前预判",
        "classicLore": "考据《山海经·中次二经》：鲜山多鸣蛇，其状如蛇而四翼，其音如磬。林雾升腾时低空盘旋，苦胆清冽非凡。"
      },
      {
        "id": "high_goose",
        "name": "高空云雁",
        "categoryLabel": "凌霄飞羽",
        "realmName": "迷雾深林 / 绝顶雪山",
        "dropDesc": "雁肉（质地紧实鲜美，御膳冰窖常备禽珍）",
        "weakspotDesc": "展翼胸腹中线，高空远景受横风与重力下坠影响显著",
        "classicLore": "考据《礼记》射礼篇：云雁乘朔风万里迁徙，飞掠绝岭高空。能于狂风之中预判提前量一箭双雕者，方称神射。"
      },
      {
        "id": "snow_hare",
        "name": "寒原雪兔",
        "categoryLabel": "冰岭走兽",
        "realmName": "第二境·绝顶雪山",
        "dropDesc": "双份兔肉（冰原肥美猎获，古渡揉饵佳品）",
        "weakspotDesc": "耳下颈窝红圈，移速迅捷宜配合凝神屏息锁稳准心",
        "classicLore": "考据《北户录》：绝顶积雪终年不化，雪兔毛色纯白与冰岩无二，唯奔跃时足下溅起碎琼方露行藏。"
      },
      {
        "id": "cliff_bharal",
        "name": "冰脊岩羊",
        "categoryLabel": "寒岩健兽",
        "realmName": "第二境·绝顶雪山",
        "dropDesc": "极品鹿肉级寒岩精肉（高价山珍）",
        "weakspotDesc": "前胸迎风气海，皮骨坚韧具备一定护甲减伤",
        "classicLore": "考据《西山经》注：岩羊善登千仞冰壁，盘角坚若寒铁，纵在朔风暴雪中亦履险如夷。"
      },
      {
        "id": "crimson_bifang",
        "name": "赤羽毕方",
        "categoryLabel": "山海奇禽",
        "realmName": "绝顶雪山 / 神农幽谷",
        "dropDesc": "雁肉、蛇胆（灵禽双料奇珍）",
        "weakspotDesc": "修颈赤翎气窍，飞行轨迹上下起伏需顺势跟瞄",
        "classicLore": "考据《山海经·西山经》：章莪之山有鸟焉，其状如鹤，一足，赤文青质而白喙，名曰毕方，掠过寒谷时尾曳流火金辉。"
      },
      {
        "id": "nuomask_shansao",
        "name": "傩面山臊",
        "categoryLabel": "幽谷精怪",
        "realmName": "第三境·神农幽谷",
        "dropDesc": "双份山猪肉级精兽肉",
        "weakspotDesc": "古木傩面眉心裂隙，破之立溃其护身瘴气",
        "classicLore": "考据《神异经》：西方深谷有精怪名山臊，覆古木彩绘傩面以惑行客，畏劲矢破空金铁铮鸣之声。"
      },
      {
        "id": "lantern_muke",
        "name": "灯笼木客",
        "categoryLabel": "幽谷精怪",
        "realmName": "第三境·神农幽谷",
        "dropDesc": "蛇胆（幽谷灵气凝结苦胆）",
        "weakspotDesc": "高举青荧灯笼与肩窝灵枢连线处",
        "classicLore": "考据《南康记》：木客居神农断崖古樟之巅，夜提青荧灵火往来峭壁，其甲木质紧密，宜配破甲词缀射猎。"
      },
      {
        "id": "lantern_muke_elite",
        "name": "精英·青灯老木客",
        "categoryLabel": "秘境精英",
        "realmName": "第三境·神农幽谷",
        "dropDesc": "双份蛇胆，凶兽境与荒神境高几率掉落精品器械与护身符",
        "weakspotDesc": "苍古木冠正中青灯灵核，重甲护体需高破甲重矢",
        "classicLore": "考据《大荒志怪录》：修行数百年之木客长老，周身萦绕琥珀灵环，守护幽谷古匠遗落的百炼锻造图谱。"
      },
      {
        "id": "obsidian_stone_elite",
        "name": "精英·玄角石魁",
        "categoryLabel": "秘境精英",
        "realmName": "第二境·绝顶雪山",
        "dropDesc": "双份极品鹿肉，凶兽境与荒神境可爆出暗金神兵与灵符",
        "weakspotDesc": "双玄角之间赤晶髓心，全图最高常规护甲需穿甲利器",
        "classicLore": "考据《山海经·北山经》：寒山玄石感天罡朔风化形为魁，步履沉稳如岳，唯眉心一缕赤阳晶核乃其命门。"
      },
      {
        "id": "treasure_red_fox",
        "name": "奇珍·招财赤狸",
        "categoryLabel": "瑞彩奇珍",
        "realmName": "全三境猎场稀有出没",
        "dropDesc": "极品鹿肉、蛇胆，凶兽境与荒神境极高掉宝权重",
        "weakspotDesc": "颔下金铃气门，奔行极快切莫贪蓄错过良机",
        "classicLore": "考据《玄中记》：赤狸尾大如云霞，喜衔山海遗宝穿林而过。与青丘灵狐结为知己同心后，林间赤狸现身机缘大增。"
      },
      {
        "id": "iron_bear_king",
        "name": "玄铁黑熊王",
        "categoryLabel": "迷雾深林镇关首领",
        "realmName": "第一境·迷雾深林（满150分降临）",
        "dropDesc": "熊掌、熊胆，高权重掉落传世暗金【穿云破甲长弓】",
        "weakspotDesc": "胸口白月牙战纹及扑脸预警时的额顶双红圈，连中两箭破招震退",
        "classicLore": "考据《尔雅·释兽》：罴如熊，黄白文，力能拔树裂石。此王久卧寒铁矿脉，肩背鬃毛坚逾精钢，折线冲锋威不可挡。"
      },
      {
        "id": "sky_eagle_king",
        "name": "苍穹金雕王",
        "categoryLabel": "绝顶雪山镇关首领",
        "realmName": "第二境·绝顶雪山（满150分降临）",
        "dropDesc": "雕翅、熊胆，高权重掉落传世暗金【落日神机重弩】",
        "weakspotDesc": "收翼俯冲刹那袒露的胸腹金翎红圈，一箭命中即可震退硬直",
        "classicLore": "考据《禽经》：金雕盘旋九霄，双翼一振便掀动雪岭狂飙改变横风风向，唯在其变线俯冲之瞬间方露一线破绽。"
      },
      {
        "id": "flame_yeti_king",
        "name": "赤焰雪怪王",
        "categoryLabel": "神农幽谷镇关首领",
        "realmName": "第三境·神农幽谷（满150分降临）",
        "dropDesc": "首领异兽肉、熊胆，高权重掉落传世暗金【穷奇羽箭囊】",
        "weakspotDesc": "咽喉赤鬃命门；注意准心死盯超0.9秒会触发侧滚闪避，投石时需优先射碎空中飞石破招",
        "classicLore": "考据《山海经·海内南经》：枭阳国在北朐之西，其为人面长唇，黑身有毛。幽谷赤焰王灵智极高，善借巨石反制猎手。"
      },
      {
        "id": "taotie_world_boss",
        "name": "吞天饕餮",
        "categoryLabel": "第40重·荒古终极首领",
        "realmName": "第三境·神农幽谷（凶兽境/荒神境高分或败三王唤醒）",
        "dropDesc": "首领异兽肉×2、熊胆、荒古兽王浓腥饵，巨幅寻宝率加成助爆【青丘九尾灵戒】",
        "weakspotDesc": "壹阶横冲噬风、贰阶开启噬灵旋涡吸箭偏折、叁阶狂暴连扑；需反向预判旋涡引力连射咽喉逆鳞破除护盾",
        "classicLore": "考据《山海经·北山经》：钩吾之山有兽焉，羊身人面，其目在腋下，虎齿人爪，其音如婴儿，名曰狍鸮，亦称饕餮，吞风噬灵威震大荒。"
      }
    ]
  },
  "equipment": {
    "schemaVersion": "1.0.0",
    "lootPrices": {
      "meat_hare": {
        "id": "meat_hare",
        "name": "兔肉",
        "category": "meat",
        "sellPrice": 2,
        "rarity": "common",
        "desc": "鲜嫩林兔肉，郑庖丁常年敞开收购。"
      },
      "meat_boar": {
        "id": "meat_boar",
        "name": "山猪肉",
        "category": "meat",
        "sellPrice": 3,
        "rarity": "common",
        "desc": "厚实紧致的野山猪肉，耐饥壮力。"
      },
      "meat_goose": {
        "id": "meat_goose",
        "name": "雁肉",
        "category": "meat",
        "sellPrice": 4,
        "rarity": "common",
        "desc": "高空云雁胸肉，御膳冰窖上佳食材。"
      },
      "meat_deer": {
        "id": "meat_deer",
        "name": "极品鹿肉",
        "category": "meat",
        "sellPrice": 8,
        "rarity": "magic",
        "desc": "灵鹿精肉，纹理如霜，山珍上品。"
      },
      "herb_snake_gall": {
        "id": "herb_snake_gall",
        "name": "蛇胆",
        "category": "herb",
        "sellPrice": 12,
        "qiCapBonus": 8,
        "rarity": "magic",
        "desc": "翠翼鸣蛇苦胆，可在白鹤药篓服食永久提升丹田内力上限+8，或售得12猎金。"
      },
      "meat_boss_paw": {
        "id": "meat_boss_paw",
        "name": "熊掌",
        "category": "meat",
        "sellPrice": 20,
        "rarity": "rare",
        "desc": "迷雾镇关首领珍材，苏月娘御膳冰窖头等山珍。"
      },
      "meat_boss_wing": {
        "id": "meat_boss_wing",
        "name": "雕翅",
        "category": "meat",
        "sellPrice": 20,
        "rarity": "rare",
        "desc": "雪巅金雕劲翎翅肉，珍稀首领猎获。"
      },
      "meat_boss_prime": {
        "id": "meat_boss_prime",
        "name": "首领异兽肉",
        "category": "meat",
        "sellPrice": 20,
        "rarity": "rare",
        "desc": "幽谷镇关异兽精肉，蕴含充沛山林灵气。"
      },
      "herb_bear_gall": {
        "id": "herb_bear_gall",
        "name": "熊胆",
        "category": "herb",
        "sellPrice": 30,
        "qiCapBonus": 18,
        "rarity": "rare",
        "desc": "镇关首领灵胆，可在白鹤药篓服食永久提升丹田内力上限+18，或售得30猎金。"
      },
      "bait_musk_liver": {
        "id": "bait_musk_liver",
        "name": "山海麝香肝饵",
        "category": "bait",
        "sellPrice": 6,
        "rarity": "magic",
        "desc": "江畔渔翁秘制腥香窝料，封存古渡鱼篓后直通《黄河古渡垂钓》诱钓大鱼。"
      },
      "bait_jade_gall": {
        "id": "bait_jade_gall",
        "name": "碧鳞灵胆钓饵",
        "category": "bait",
        "sellPrice": 15,
        "rarity": "rare",
        "desc": "融翠翼蛇胆揉制的清冽灵饵，封存后供《黄河古渡垂钓》诱引寒潭珍鳞。"
      },
      "bait_beast_king": {
        "id": "bait_beast_king",
        "name": "荒古兽王浓腥饵",
        "category": "bait",
        "sellPrice": 28,
        "rarity": "unique",
        "desc": "取终极首领异兽精髓秘炼的传奇大饵，封存后可引黄河古渡镇河巨鳞咬钩。"
      },
      "arrow_armor_pierce": {
        "id": "arrow_armor_pierce",
        "name": "破甲灵箭",
        "category": "consumable",
        "sellPrice": 5,
        "rarity": "magic",
        "desc": "淬火精制破甲灵箭，随身携带可在猎场增幅箭矢破甲锋芒。"
      },
      "herb_morning_dew": {
        "id": "herb_morning_dew",
        "name": "晨露疗伤散",
        "category": "herb",
        "sellPrice": 10,
        "qiCapBonus": 6,
        "rarity": "magic",
        "desc": "白芷晨采灵露所制散剂，可在白鹤药篓服食调养气海并永久提升丹田内力上限。"
      },
      "refined_iron": {
        "id": "refined_iron",
        "name": "精铁",
        "category": "material",
        "sellPrice": 3,
        "rarity": "common",
        "desc": "熔炼闲置凡品与灵品器械所得精铁，可供铁匠铺锻造打磨。"
      },
      "fish_yellow_carp": {
        "id": "fish_yellow_carp",
        "name": "金鳞黄河鲤",
        "category": "fish",
        "sellPrice": 18,
        "rarity": "rare",
        "desc": "古渡垂钓所得金鳞灵鱼，入锅烹制醒神御膳。"
      },
      "fish_frost_turtle": {
        "id": "fish_frost_turtle",
        "name": "寒潭玄龟",
        "category": "fish",
        "sellPrice": 28,
        "rarity": "rare",
        "desc": "古渡垂钓珍稀玄龟，可煨制极品抗煞灵汤。"
      },
      "fish_red_bream": {
        "id": "fish_red_bream",
        "name": "赤尾鲂",
        "category": "fish",
        "sellPrice": 12,
        "rarity": "magic",
        "desc": "古渡清甜河鲂，搭配猎肉烹制行军御膳。"
      },
      "ore_cold_iron": {
        "id": "ore_cold_iron",
        "name": "寒铁矿",
        "category": "ore",
        "sellPrice": 8,
        "rarity": "magic",
        "desc": "青松灵脉所出寒铁，供老胡锻造二十重阶梯重弓。"
      },
      "ore_crimson_copper": {
        "id": "ore_crimson_copper",
        "name": "赤铜髓",
        "category": "ore",
        "sellPrice": 16,
        "rarity": "rare",
        "desc": "灵脉深处赤金矿髓，供老胡锻造四十重神弓与陨铁箭簇。"
      },
      "ore_buzhou_meteor": {
        "id": "ore_buzhou_meteor",
        "name": "不周陨铁",
        "category": "ore",
        "sellPrice": 35,
        "rarity": "unique",
        "desc": "天柱坠落幽紫陨铁，可锻六十重镇岳弓或重铸珍品古宝词条。"
      },
      "arrow_meteor_pierce": {
        "id": "arrow_meteor_pierce",
        "name": "破甲陨铁箭簇",
        "category": "consumable",
        "sellPrice": 9,
        "rarity": "rare",
        "desc": "陨铁淬炼箭簇，专克凶兽与荒神境石肤精怪。"
      },
      "coat_crimson_flame": {
        "id": "coat_crimson_flame",
        "name": "赤焰涂矢膏",
        "category": "coating",
        "sellPrice": 16,
        "rarity": "rare",
        "desc": "本草丹炉所炼赤焰涂膏，附魔羽箭全额击穿荒神境躯干玄甲物免。"
      },
      "coat_frost_venom": {
        "id": "coat_frost_venom",
        "name": "寒霜淬毒露",
        "category": "coating",
        "sellPrice": 18,
        "rarity": "rare",
        "desc": "本草丹炉寒霜灵露，减速破甲并击穿荒神境躯干玄甲物免。"
      },
      "coat_thunder_ward": {
        "id": "coat_thunder_ward",
        "name": "惊雷破煞散",
        "category": "coating",
        "sellPrice": 24,
        "rarity": "unique",
        "desc": "本草丹炉雷火秘散，连锁落雷击穿荒神境躯干玄甲物免。"
      },
      "item_taixu_elixir": {
        "id": "item_taixu_elixir",
        "name": "太乙紫金丹",
        "category": "elixir",
        "sellPrice": 22,
        "rarity": "rare",
        "desc": "猎场腰带栏瞬服灵丹，立刻回复六成气血与内力。"
      },
      "item_xisui_pill": {
        "id": "item_xisui_pill",
        "name": "洗髓易筋丹",
        "category": "respec",
        "sellPrice": 35,
        "rarity": "unique",
        "desc": "潜能修行面板服食，无损归还全部已分配四维潜能点数。"
      },
      "dish_warm_cold_soup": {
        "id": "dish_warm_cold_soup",
        "name": "暖身抗寒羹",
        "category": "dish",
        "sellPrice": 16,
        "rarity": "rare",
        "desc": "出猎前食用，连护三局全抗性加二十、临时气血加十五。"
      },
      "dish_roasted_venison": {
        "id": "dish_roasted_venison",
        "name": "芦雪庵炙鹿肉",
        "category": "dish",
        "sellPrice": 20,
        "rarity": "rare",
        "desc": "出猎前食用，连护三局全抗性加二十五、临时气血加二十。"
      },
      "dish_braised_bear_paw": {
        "id": "dish_braised_bear_paw",
        "name": "御制红焖熊掌",
        "category": "dish",
        "sellPrice": 32,
        "rarity": "rare",
        "desc": "出猎前食用，连护三局全抗性加四十、临时气血加三十五。"
      },
      "dish_golden_carp_soup": {
        "id": "dish_golden_carp_soup",
        "name": "金鳞醒神羹",
        "category": "dish",
        "sellPrice": 26,
        "rarity": "rare",
        "desc": "出猎前食用，连护三局全抗性加三十二并加快丹田回气。"
      },
      "dish_frost_turtle_broth": {
        "id": "dish_frost_turtle_broth",
        "name": "寒潭玄龟汤",
        "category": "dish",
        "sellPrice": 38,
        "rarity": "unique",
        "desc": "出猎前食用，连护三局全抗性加四十五、临时气血加四十。"
      }
    },
    "rarityTiers": {
      "common": {
        "id": "common",
        "alias": "white",
        "label": "凡品",
        "fullLabel": "凡品普通",
        "color": "#E6E2D8",
        "borderColor": "#E6E2D8",
        "rank": 1,
        "affixMin": 0,
        "affixMax": 0
      },
      "magic": {
        "id": "magic",
        "alias": "magic",
        "label": "灵品",
        "fullLabel": "灵品魔法",
        "color": "#59B2FF",
        "borderColor": "#59B2FF",
        "rank": 2,
        "affixMin": 1,
        "affixMax": 2
      },
      "rare": {
        "id": "rare",
        "alias": "rare",
        "label": "珍品",
        "fullLabel": "珍品精英",
        "color": "#FFD84D",
        "borderColor": "#FFD84D",
        "rank": 3,
        "affixMin": 3,
        "affixMax": 4
      },
      "legendary": {
        "id": "legendary",
        "alias": "unique",
        "label": "古宝传奇",
        "fullLabel": "暗金古宝",
        "color": "#D49B38",
        "borderColor": "#D49B38",
        "rank": 4,
        "affixMin": 1,
        "affixMax": 1
      }
    },
    "shopSupplies": [
      {
        "id": "supply_arrows_20",
        "name": "精制羽箭 ×20",
        "type": "consumable_arrows",
        "arrowsAdd": 20,
        "price": 30,
        "vendor": "孙掌柜平价补给",
        "desc": "补充20支锋利雕翎羽箭，出猎必备。"
      },
      {
        "id": "w_wood_bow",
        "name": "白木弓",
        "type": "equipment",
        "slot": "mainHand",
        "subType": "two_hand_bow",
        "rarity": "white",
        "price": 40,
        "vendor": "孙掌柜平价补给",
        "stats": {
          "atk": 15
        },
        "desc": "老桑木削制的踏实猎弓，凡尘境与开荒皆宜。"
      },
      {
        "id": "w_willow_quiver",
        "name": "白柳叶箭囊",
        "type": "equipment",
        "slot": "offHand",
        "subType": "quiver",
        "rarity": "white",
        "price": 25,
        "vendor": "孙掌柜平价补给",
        "stats": {
          "atk": 6,
          "extraArrows": 4
        },
        "desc": "轻便柳编箭囊，主手拿双手弓或轻弩皆可挂载。"
      }
    ],
    "armoryShop": [
      {
        "id": "armory_blue_crossbow",
        "name": "军械·寒铁轻弩",
        "slot": "mainHand",
        "subType": "hand_crossbow",
        "rarity": "magic",
        "price": 120,
        "stats": {
          "atk": 22,
          "armorPen": 5,
          "extraArrows": 4
        },
        "desc": "陆轻舟特供单手轻弩，支持主副手双持轻弩配装。"
      },
      {
        "id": "armory_blue_quiver",
        "name": "军械·寻宝犀皮囊",
        "slot": "offHand",
        "subType": "quiver",
        "rarity": "magic",
        "price": 135,
        "stats": {
          "atk": 10,
          "extraArrows": 6,
          "mf": 14
        },
        "desc": "镶铜犀皮箭囊，兼顾备箭量与寻宝灵运。"
      },
      {
        "id": "armory_rare_bow",
        "name": "镇店·百锻惊雷重弩",
        "slot": "mainHand",
        "subType": "heavy_crossbow",
        "rarity": "rare",
        "price": 280,
        "requirements": {
          "bili": 45
        },
        "stats": {
          "atk": 36,
          "armorPen": 10,
          "weakspotScale": 0.14,
          "mf": 16
        },
        "desc": "陆轻舟军械柜镇店黄装重弩（注：军械柜严守行规，绝不出售暗金神兵）。"
      },
      {
        "id": "armory_rare_ring",
        "name": "镇店·金丝贪狼扳指",
        "slot": "ring",
        "subType": "ring",
        "rarity": "rare",
        "price": 240,
        "stats": {
          "atk": 8,
          "armorPen": 6,
          "mf": 22,
          "stayExtend": 0.15
        },
        "desc": "名匠精雕扳指，显著提升凶兽境与荒神境寻宝效率。"
      }
    ],
    "whiteBases": [
      {
        "baseId": "base_pine_bow",
        "name": "青松长弓",
        "slot": "mainHand",
        "subType": "two_hand_bow",
        "baseStats": {
          "atk": 16
        }
      },
      {
        "baseId": "base_iron_xbow",
        "name": "玄铁重弩",
        "slot": "mainHand",
        "subType": "heavy_crossbow",
        "baseStats": {
          "atk": 20,
          "armorPen": 3
        }
      },
      {
        "baseId": "base_swift_hxbow",
        "name": "飞燕手弩",
        "slot": "mainHand",
        "subType": "hand_crossbow",
        "baseStats": {
          "atk": 12,
          "extraArrows": 3
        }
      },
      {
        "baseId": "base_leather_quiver",
        "name": "牛皮箭囊",
        "slot": "offHand",
        "subType": "quiver",
        "baseStats": {
          "atk": 7,
          "extraArrows": 5
        }
      },
      {
        "baseId": "base_hunt_coat",
        "name": "山林猎衣",
        "slot": "armor",
        "subType": "armor",
        "baseStats": {
          "atk": 5,
          "bossTimeSave": 0.4
        }
      },
      {
        "baseId": "base_hawk_hood",
        "name": "苍鹰束冠",
        "slot": "helm",
        "subType": "helm",
        "baseStats": {
          "atk": 4,
          "weakspotScale": 0.06
        }
      },
      {
        "baseId": "base_bone_ring",
        "name": "兽骨扳指",
        "slot": "ring",
        "subType": "ring",
        "baseStats": {
          "atk": 5
        }
      }
    ],
    "affixPool": [
      {
        "key": "atk",
        "label": "基础伤害",
        "min": 5,
        "max": 22,
        "isFloat": false,
        "prefix": "破军之",
        "suffix": "·劲力"
      },
      {
        "key": "armorPen",
        "label": "破甲穿透",
        "min": 3,
        "max": 14,
        "isFloat": false,
        "prefix": "穿甲之",
        "suffix": "·破坚"
      },
      {
        "key": "drawSpeedBonus",
        "label": "疾弦蓄力",
        "min": 0.08,
        "max": 0.2,
        "isFloat": true,
        "prefix": "疾弦之",
        "suffix": "·迅矢"
      },
      {
        "key": "critBonus",
        "label": "要害暴击",
        "min": 0.1,
        "max": 0.28,
        "isFloat": true,
        "prefix": "破空之",
        "suffix": "·致命"
      },
      {
        "key": "extraArrows",
        "label": "额外箭容",
        "min": 3,
        "max": 9,
        "isFloat": false,
        "prefix": "丰羽之",
        "suffix": "·连珠"
      },
      {
        "key": "weakspotScale",
        "label": "要害圈放大",
        "min": 0.08,
        "max": 0.28,
        "isFloat": true,
        "prefix": "鹰眼之",
        "suffix": "·洞微"
      },
      {
        "key": "mf",
        "label": "寻宝率",
        "min": 8,
        "max": 26,
        "isFloat": false,
        "prefix": "吉星之",
        "suffix": "·寻珍"
      },
      {
        "key": "bossTimeSave",
        "label": "减首领反击扣时",
        "min": 0.5,
        "max": 1.8,
        "isFloat": true,
        "prefix": "镇岳之",
        "suffix": "·稳守"
      },
      {
        "key": "stayExtend",
        "label": "猎物停留延长",
        "min": 0.1,
        "max": 0.3,
        "isFloat": true,
        "prefix": "定风之",
        "suffix": "·留踪"
      },
      {
        "key": "allResist",
        "label": "煞气寒毒全抗",
        "min": 5,
        "max": 18,
        "isFloat": false,
        "prefix": "辟煞之",
        "suffix": "·固元"
      }
    ],
    "rareAffixPool": [
      {
        "key": "bossDmgBonus",
        "label": "首领增伤",
        "min": 0.12,
        "max": 0.26,
        "isFloat": true,
        "prefix": "斩王之",
        "suffix": "·镇岳"
      },
      {
        "key": "weakCritBonus",
        "label": "弱点暴伤",
        "min": 0.15,
        "max": 0.35,
        "isFloat": true,
        "prefix": "贯日之",
        "suffix": "·裂心"
      },
      {
        "key": "arrowRecoverChance",
        "label": "箭矢回收概率",
        "min": 0.1,
        "max": 0.24,
        "isFloat": true,
        "prefix": "回锋之",
        "suffix": "·续羽"
      }
    ],
    "charmsConfig": {
      "smallCharm": {
        "type": "small_charm",
        "name": "山海小护身符",
        "bagCap": 8,
        "mfRangeNormalRoll": [
          2,
          7
        ],
        "mfRangeHellUpper": [
          5,
          7
        ],
        "subBonusAtkRange": [
          1,
          3
        ]
      },
      "largeCharm": {
        "type": "large_charm",
        "name": "太古大护身符",
        "bagCap": 2,
        "mfRangeNormalRoll": [
          2,
          6
        ],
        "mfRangeHellUpper": [
          4,
          6
        ],
        "subBonusArmorPenRange": [
          2,
          5
        ]
      },
      "maxTotalCharmMF": 68
    },
    "legendaries": [
      {
        "uniqueId": "leg_houyi_sun_bow",
        "name": "后羿落日弓",
        "slot": "mainHand",
        "subType": "two_hand_bow",
        "slotLabel": "武器",
        "rarity": "legendary",
        "requirements": {
          "bili": 85
        },
        "legendaryEffectId": "houyi_sun_burn_pierce",
        "legendaryEffectName": "落日灼穿",
        "legendaryEffectDesc": "满蓄力射击附带灼烧穿透，对首领要害伤害+45%",
        "exclusiveHint": "古宝传奇神弓 · 满弦灼烧穿透",
        "stats": {
          "atk": 62,
          "armorPen": 18,
          "weakspotScale": 0.22,
          "bossDmgBonus": 0.2,
          "mf": 24
        },
        "lore": "上古射日神弓遗脉，满弦之际箭簇生炎，一矢破甲焚心。"
      },
      {
        "uniqueId": "leg_kunlun_frost_xbow",
        "name": "昆仑寒霜弩",
        "slot": "mainHand",
        "subType": "heavy_crossbow",
        "slotLabel": "武器",
        "rarity": "legendary",
        "requirements": {
          "shenshi": 80
        },
        "legendaryEffectId": "kunlun_frost_slow",
        "legendaryEffectName": "寒霜凝滞",
        "legendaryEffectDesc": "命中首领令其移速与攻击前摇减速35%（持续2秒）",
        "exclusiveHint": "古宝传奇寒弩 · 冰霜缓速控场",
        "stats": {
          "atk": 58,
          "armorPen": 20,
          "drawSpeedBonus": 0.15,
          "allResist": 12,
          "mf": 22
        },
        "lore": "昆仑玄冰淬炼而成的机括重弩，矢落生霜，令凶兽步履维艰。"
      },
      {
        "uniqueId": "leg_baibu_quiver",
        "name": "百步穿杨壶",
        "slot": "offHand",
        "subType": "quiver",
        "slotLabel": "箭袋",
        "rarity": "legendary",
        "requirements": {
          "shenfa": 90
        },
        "legendaryEffectId": "baibu_weakspot_recycle",
        "legendaryEffectName": "穿杨续箭",
        "legendaryEffectDesc": "命中要害有40%概率不消耗箭矢，并额外回收1支破甲灵箭",
        "exclusiveHint": "古宝传奇箭袋 · 要害回箭续航",
        "stats": {
          "atk": 26,
          "extraArrows": 12,
          "weakspotScale": 0.24,
          "arrowRecoverChance": 0.15,
          "mf": 26
        },
        "lore": "养由基传世神箭壶，箭中要害则灵气反哺，矢不虚发。"
      },
      {
        "uniqueId": "leg_qingqiu_nine_tail_pendant",
        "name": "青丘九尾佩",
        "slot": "ring",
        "subType": "talisman",
        "slotLabel": "护身符",
        "rarity": "legendary",
        "requirements": {
          "shenshi": 75
        },
        "legendaryEffectId": "qingqiu_death_defy",
        "legendaryEffectName": "九尾护主",
        "legendaryEffectDesc": "每场首领战自动抵挡1次致命伤害，并触发3秒凝神缓时",
        "exclusiveHint": "古宝传奇护身符 · 绝境免死缓时",
        "stats": {
          "atk": 18,
          "bossTimeSave": 1.5,
          "allResist": 15,
          "mf": 32
        },
        "lore": "青丘仙狐凝灵所化九尾古玉佩，危急刹那替主挡劫、凝滞光阴。"
      },
      {
        "uniqueId": "bow_xingtian_earthbreaker",
        "name": "刑天断岳弓",
        "slot": "mainHand",
        "subType": "two_hand_bow",
        "slotLabel": "武器",
        "rarity": "legendary",
        "requirements": {
          "bili": 85,
          "gengu": 40
        },
        "legendaryEffectId": "xingtian_earthbreaker_split_shield",
        "legendaryEffectName": "断岳破妄",
        "legendaryEffectDesc": "散射灵矢伤害+40%，命中魔神幻身与护盾造成双倍破甲伤害",
        "exclusiveHint": "通天塔专属古宝 · 散射灵矢增幅与双倍破妄破盾",
        "stats": {
          "atk": 66,
          "armorPen": 22,
          "weakspotScale": 0.24,
          "bossDmgBonus": 0.25,
          "mf": 28
        },
        "lore": "不周山顶残魂古铁所铸神弓，三连贯月灵矢破妄碎盾无往不利。"
      }
    ],
    "uniques": [
      {
        "uniqueId": "u_chuanyun_bow",
        "name": "穿云弓",
        "slot": "mainHand",
        "subType": "two_hand_bow",
        "rarity": "unique",
        "exclusiveHint": "玄铁黑熊王高权重招牌暗金",
        "stats": {
          "atk": 46,
          "armorPen": 14,
          "weakspotScale": 0.26,
          "mf": 20
        },
        "lore": "取迷雾千年古桑配玄铁熊筋绷弦，满弦一箭可贯层云破重甲。"
      },
      {
        "uniqueId": "u_luori_crossbow",
        "name": "落日神机重弩",
        "slot": "mainHand",
        "subType": "heavy_crossbow",
        "rarity": "unique",
        "exclusiveHint": "苍穹金雕王招牌暗金",
        "stats": {
          "atk": 56,
          "armorPen": 18,
          "bossTimeSave": 1.2,
          "mf": 18
        },
        "lore": "上古匠师仿大羿射日机括所铸，重矢出膛如惊雷裂石。"
      },
      {
        "uniqueId": "u_liuxing_handbow",
        "name": "流星追月手弩",
        "slot": "mainHand",
        "subType": "hand_crossbow",
        "rarity": "unique",
        "exclusiveHint": "支持主副手双持暗金轻弩",
        "stats": {
          "atk": 34,
          "armorPen": 9,
          "extraArrows": 8,
          "mf": 22
        },
        "lore": "小巧如燕颔，连珠疾发似流星赶月，双持披挂箭如骤雨。"
      },
      {
        "uniqueId": "u_jingwei_handbow",
        "name": "精卫衔微轻弩",
        "slot": "mainHand",
        "subType": "hand_crossbow",
        "rarity": "unique",
        "exclusiveHint": "支持主副手双持暗金轻弩",
        "stats": {
          "atk": 32,
          "armorPen": 13,
          "stayExtend": 0.28,
          "mf": 20
        },
        "lore": "东海灵木镶嵌赤玉机牙，所指猎物皆为灵气所慑而驻足。"
      },
      {
        "uniqueId": "u_qiongqi_quiver",
        "name": "穷奇羽箭囊",
        "slot": "offHand",
        "subType": "quiver",
        "rarity": "unique",
        "exclusiveHint": "赤焰雪怪王高权重招牌暗金箭囊",
        "stats": {
          "atk": 24,
          "extraArrows": 12,
          "weakspotScale": 0.24,
          "mf": 26
        },
        "lore": "凶兽劲羽织就的传世箭囊，搭双手弓或单手弩皆可锋芒毕露。"
      },
      {
        "uniqueId": "u_kuafu_armor",
        "name": "夸父逐日猎装",
        "slot": "armor",
        "subType": "armor",
        "rarity": "unique",
        "exclusiveHint": "全境首领暗金重装",
        "stats": {
          "atk": 18,
          "armorPen": 8,
          "bossTimeSave": 2.0,
          "mf": 24
        },
        "lore": "浸染大荒晨曦金辉的劲装，即便直面首领狂暴扑击亦稳如泰山。"
      },
      {
        "uniqueId": "u_yingzhao_helm",
        "name": "英招巡天束冠",
        "slot": "helm",
        "subType": "helm",
        "rarity": "unique",
        "exclusiveHint": "全境首领暗金头冠",
        "stats": {
          "atk": 15,
          "weakspotScale": 0.3,
          "stayExtend": 0.24,
          "mf": 22
        },
        "lore": "冠缀天马金翎，目视百步之外走兽破绽纤毫毕现。"
      },
      {
        "uniqueId": "u_qingqiu_ring",
        "name": "青丘九尾灵戒",
        "slot": "ring",
        "subType": "ring",
        "rarity": "unique",
        "exclusiveHint": "顶格寻宝率传奇灵戒",
        "stats": {
          "atk": 14,
          "extraArrows": 6,
          "mf": 35
        },
        "lore": "青丘仙泽凝结而成的温润玉韘，佩戴者入山每获奇珍异宝。"
      },
      {
        "uniqueId": "u_shennong_ring",
        "name": "神农百草玉韘",
        "slot": "ring",
        "subType": "ring",
        "rarity": "unique",
        "exclusiveHint": "攻守兼备传奇扳指",
        "stats": {
          "atk": 16,
          "armorPen": 15,
          "bossTimeSave": 1.6,
          "mf": 22
        },
        "lore": "幽谷古玉雕琢的拉弓玉韘，扣弦轻灵而破甲摧坚。"
      }
    ],
    "blueprints": [
      {
        "blueprintId": "bp_hundred_pierce_bow",
        "name": "《百炼穿云长弓图谱》",
        "targetSlot": "mainHand",
        "subType": "two_hand_bow",
        "essenceCost": 4,
        "goldCost": 90,
        "craftedItem": {
          "name": "百炼·破霭穿甲弓",
          "slot": "mainHand",
          "subType": "two_hand_bow",
          "rarity": "rare",
          "requirements": {
            "bili": 45
          },
          "stats": {
            "atk": 38,
            "armorPen": 12,
            "weakspotScale": 0.18,
            "mf": 16
          }
        }
      },
      {
        "blueprintId": "bp_twin_star_hxbow",
        "name": "《双星连珠轻弩图谱》",
        "targetSlot": "mainHand",
        "subType": "hand_crossbow",
        "essenceCost": 4,
        "goldCost": 85,
        "craftedItem": {
          "name": "百炼·双星追风弩",
          "slot": "mainHand",
          "subType": "hand_crossbow",
          "rarity": "rare",
          "stats": {
            "atk": 28,
            "armorPen": 9,
            "extraArrows": 7,
            "mf": 18
          }
        }
      },
      {
        "blueprintId": "bp_gold_wolf_quiver",
        "name": "《金丝贪狼箭囊图谱》",
        "targetSlot": "offHand",
        "subType": "quiver",
        "essenceCost": 3,
        "goldCost": 75,
        "craftedItem": {
          "name": "百炼·贪狼寻珍囊",
          "slot": "offHand",
          "subType": "quiver",
          "rarity": "rare",
          "stats": {
            "atk": 16,
            "extraArrows": 9,
            "mf": 24
          }
        }
      },
      {
        "blueprintId": "bp_xuanwu_coat",
        "name": "《玄武护心猎甲图谱》",
        "targetSlot": "armor",
        "subType": "armor",
        "essenceCost": 3,
        "goldCost": 70,
        "craftedItem": {
          "name": "百炼·玄武镇岳甲",
          "slot": "armor",
          "subType": "armor",
          "rarity": "rare",
          "requirements": {
            "gengu": 50
          },
          "stats": {
            "atk": 14,
            "armorPen": 7,
            "allResist": 14,
            "bossTimeSave": 1.6,
            "mf": 18
          }
        }
      }
    ]
  },
  "characters": {
    "schemaVersion": "1.1.0",
    "totalCount": 10,
    "characters": [
      {
        "id": "heroine_archer",
        "name": "云惊鸿",
        "title": "飞羽女猎师",
        "group": "five_beauties",
        "isPlayableHero": true,
        "building": "青松村·演武箭坪",
        "themeColor": "#e69c56",
        "portraitKey": "portraits/heroine_archer.png",
        "voiceHookKey": "voices/heroine_archer_3s.mp3",
        "themeTrackKey": "ost/char_heroine_30s.mp3",
        "bio": "出身山海猎门世家的飒爽女箭手，善于听风辨位、凝神屏息一箭点破巨兽破绽。",
        "bondPassives": {
          "confidant": "知己绝学·听风辨位：要害红圈判定半径额外放大6%",
          "soulmate": "同心绝学·惊鸿一瞥：要害红圈判定放大12%，拉弓呼吸微摆降低15%"
        },
        "bondStories": [
          {
            "stage": 1,
            "unlockAffinity": 0,
            "title": "初识 · 青松相逢",
            "narrative": "晨雾未散，演武箭坪上破风声清越。云惊鸿反手收弓，百步外松枝落叶正中叶脉。她回眸颔首：“大荒猛兽虽披重甲，气门流转处必留一线破绽，同道可愿与我比试三箭？”"
          },
          {
            "stage": 2,
            "unlockAffinity": 30,
            "title": "知己 · 把酒论猎",
            "narrative": "篝火映照箭囊雕翎，云惊鸿取出一枚祖传骨韘细细擦拭：“家父曾深入神农幽谷追索荒古凶踪，留下半卷听风箭谱。与君并肩数场，方知世间真有呼吸相合的同道。”"
          },
          {
            "stage": 3,
            "unlockAffinity": 70,
            "title": "同心 · 大荒共武",
            "narrative": "绝顶风雪呼啸，云惊鸿将一缕赤金剑穗系于你的弓弰之上，眸光澄澈如星：“纵使第四十重荒古巨兽横绝幽谷，只要你的箭锋所向，惊鸿之羽便永不偏离半寸！”"
          }
        ]
      },
      {
        "id": "su_yueniang",
        "name": "苏月娘",
        "title": "迎客酒肆与冰窖掌柜",
        "group": "five_beauties",
        "isPlayableHero": false,
        "building": "青松村·迎客客栈 / 御膳冰窖",
        "themeColor": "#f28b82",
        "portraitKey": "portraits/su_yueniang.png",
        "voiceHookKey": "voices/su_yueniang_3s.mp3",
        "themeTrackKey": "ost/char_su_yueniang_30s.mp3",
        "bio": "温柔护短的客栈老板娘。猎手空手归村时总备好热汤与补给羽箭，亦掌管连通御膳江湖的冰窖鲜肉库。",
        "bondPassives": {
          "confidant": "知己绝学·温酒留香：茶韵增益与行军鱼干持续局数延长1局",
          "soulmate": "同心绝学·岁暖长筵：茶韵增益持续局数延长2局，售卖野味猎金收益+15%"
        },
        "bondStories": [
          {
            "stage": 1,
            "unlockAffinity": 0,
            "title": "初识 · 青松相逢",
            "narrative": "檐下暖灯摇曳，苏月娘掀开厚毡帘，端出一碗热气腾腾的山姜鹿茸汤：“初来青松村的猎手总爱逞强硬闯寒山，喝下这碗暖身汤，月娘替你记着归家的灯火。”"
          },
          {
            "stage": 2,
            "unlockAffinity": 30,
            "title": "知己 · 把酒论猎",
            "narrative": "夜深打烊，苏月娘引你步入寒气森森的御膳冰窖，轻抚封存齐整的山珍玉匣：“早年我在京华御膳房历练，深知一味好汤能令壮士气脉绵长。往后你的行军灵膳，月娘亲自替你煨制封温。”"
          },
          {
            "stage": 3,
            "unlockAffinity": 70,
            "title": "同心 · 大荒共武",
            "narrative": "桂花陈酿启封，满室生香。苏月娘盈盈执壶为你满饮：“大荒风霜再烈，这青松客栈与满窖奇珍皆是你的后盾。平安归来，月娘年年岁岁为你温酒洗尘。”"
          }
        ]
      },
      {
        "id": "shen_qingming",
        "name": "沈清茗",
        "title": "清风茶馆茶博士",
        "group": "five_beauties",
        "isPlayableHero": false,
        "building": "青松村·清风茶馆",
        "themeColor": "#81c995",
        "portraitKey": "portraits/shen_qingming.png",
        "voiceHookKey": "voices/shen_qingming_3s.mp3",
        "themeTrackKey": "ost/char_shen_qingming_30s.mp3",
        "bio": "精通《茶经》的江南茶艺大家，出猎前饮她一盏现点灵茶可稳弓凝神、洞察破绽，亦喜与猎手切磋斗茶。",
        "bondPassives": {
          "confidant": "知己绝学·清茗回甘：猎场丹田内力自然回复每秒+2.5",
          "soulmate": "同心绝学·松风入定：丹田内力回复每秒+5，每局出猎额外获赠3支雕翎羽箭"
        },
        "bondStories": [
          {
            "stage": 1,
            "unlockAffinity": 0,
            "title": "初识 · 青松相逢",
            "narrative": "竹窗外松涛阵阵，沈清茗素手执竹筅击拂汤花，盏中白乳浮雪久聚不散：“射艺如煎茶，心浮则水老汤散，气定方能一矢中的。请品此盏云雾毛峰。”"
          },
          {
            "stage": 2,
            "unlockAffinity": 30,
            "title": "知己 · 把酒论猎",
            "narrative": "细雨敲檐，沈清茗取出珍藏的顾渚紫笋茶饼，与你相对论道：“世人饮茶止于解渴，唯有小友能辨出二沸涌泉连珠时的松风清韵，堪称清茗山中第一知音。”"
          },
          {
            "stage": 3,
            "unlockAffinity": 70,
            "title": "同心 · 大荒共武",
            "narrative": "晨曦微露，沈清茗将一枚温润茶香囊佩于你的护腕内侧：“此囊融高山岩茶与灵泉清气，纵在幽谷激战亦可助你吐纳生津、神思清明如镜。”"
          }
        ]
      },
      {
        "id": "bai_zhi",
        "name": "白芷",
        "title": "山林药圃医女",
        "group": "five_beauties",
        "isPlayableHero": false,
        "building": "青松村·山林药圃",
        "themeColor": "#78d9ec",
        "portraitKey": "portraits/bai_zhi.png",
        "voiceHookKey": "voices/bai_zhi_3s.mp3",
        "themeTrackKey": "ost/char_bai_zhi_30s.mp3",
        "bio": "背竹篓识百草的清雅医女，悉心照料药圃晨露灵草，并将大荒异兽奇珍编撰成八卷《山海本草》图鉴。",
        "bondPassives": {
          "confidant": "知己绝学·百草培元：丹田内力上限永久+12",
          "soulmate": "同心绝学·灵枢长春：丹田内力上限+26，药圃晨露离线采收收益提升25%"
        },
        "bondStories": [
          {
            "stage": 1,
            "unlockAffinity": 0,
            "title": "初识 · 青松相逢",
            "narrative": "药圃篱边晨露晶莹，白芷拂去额前碎发，小心翼翼将一株九叶灵芝移入紫砂钵：“山中鸣蛇与巨熊虽凶悍，其苦胆以晨露化服却能拓宽经脉丹田，切莫糟蹋了天材地宝。”"
          },
          {
            "stage": 2,
            "unlockAffinity": 30,
            "title": "知己 · 把酒论猎",
            "narrative": "灯下翻阅手绘《山海本草》，白芷指尖轻点泛黄纸页：“多亏小友每次进山带回珍稀见闻，这八卷异兽本草方得补全。我为你配了一帖固本培元散，可助屏息久战不竭。”"
          },
          {
            "stage": 3,
            "unlockAffinity": 70,
            "title": "同心 · 大荒共武",
            "narrative": "百草园满目芳菲，白芷将一枚亲手编结的青玉药囊递入你掌心：“医者仁心，本不喜兵戈；但知你进山是为护佑一方村寨安宁，白芷愿倾毕生医术护你周全。”"
          }
        ]
      },
      {
        "id": "qingqiu_fox",
        "name": "青丘灵狐",
        "title": "秘林瑞兽仙踪",
        "group": "five_beauties",
        "isPlayableHero": false,
        "building": "三境秘林·名士奇遇",
        "themeColor": "#f6ad55",
        "portraitKey": "portraits/qingqiu_fox.png",
        "voiceHookKey": "voices/qingqiu_fox_3s.mp3",
        "themeTrackKey": "ost/char_qingqiu_fox_30s.mp3",
        "bio": "踏月而行的青丘灵狐仙子，唯在凶兽境与荒神境猎场震退镇关首领后偶现真容，为有缘猎手赐下寻宝洪福。",
        "bondPassives": {
          "confidant": "知己绝学·瑞气引珍：奇珍赤狸与精英精怪刷新权重提升35%，寻宝率+8%",
          "soulmate": "同心绝学·九尾赐福：奇珍赤狸与精英精怪刷新权重提升75%，寻宝率+18%"
        },
        "bondStories": [
          {
            "stage": 1,
            "unlockAffinity": 0,
            "title": "初识 · 青松相逢",
            "narrative": "古松月影婆娑，一袭琥珀轻裘踏雾而来，灵狐掩唇轻笑：“凡俗猎人入山只见皮肉，负命人箭下却有止戈仁风，难怪林间瑞气纷纷向你聚拢。”"
          },
          {
            "stage": 2,
            "unlockAffinity": 30,
            "title": "知己 · 把酒论猎",
            "narrative": "幽谷荧光流转，青丘灵狐折下一枝金桂轻点你的箭囊：“山海奇珍皆有灵性，心怀澄明者方得神兵认主。这缕青丘瑞泽留予你，林中招财赤狸见之必来相迎。”"
          },
          {
            "stage": 3,
            "unlockAffinity": 70,
            "title": "同心 · 大荒共武",
            "narrative": "九天星河垂落雪巅，青丘灵狐身后隐现流光瑞影：“千载修行难觅一知己。自今日起，青丘气运与君共结同心，大荒深处埋藏的上古暗金奇珍皆为你绽放霞光！”"
          }
        ]
      },
      {
        "id": "hero_hunter",
        "name": "秦烈",
        "title": "束发唐甲猎魂师",
        "group": "five_heroes",
        "isPlayableHero": true,
        "building": "青松村·演武箭坪",
        "themeColor": "#d6b065",
        "portraitKey": "portraits/hero_hunter.png",
        "voiceHookKey": "voices/hero_hunter_3s.mp3",
        "themeTrackKey": "ost/char_hero_hunter_30s.mp3",
        "bio": "束发披轻唐甲的关中劲弩好手，臂力千钧，专精重弓强弩正面硬撼山海巨兽。",
        "bondPassives": {
          "confidant": "知己绝学·关中劲臂：基础总伤害永久+5",
          "soulmate": "同心绝学·千钧破阵：基础总伤害+11，破甲穿透+3"
        },
        "bondStories": [
          {
            "stage": 1,
            "unlockAffinity": 0,
            "title": "初识 · 青松相逢",
            "narrative": "演武场铁靶轰然震颤，秦烈单臂挽开八石铁胎弓，朗声大笑：“好眼力！关中男儿行猎大荒，讲的便是一力降十会，且看这重矢如何洞穿玄铁重甲！”"
          },
          {
            "stage": 2,
            "unlockAffinity": 30,
            "title": "知己 · 把酒论猎",
            "narrative": "村口篝火烈酒正酣，秦烈拍着胸前斑驳的明光轻甲感慨道：“昔年边塞戍守曾遇荒原异兽袭营，自那时起我便立誓铸尽天下强弩。痛快，干了这一碗！”"
          },
          {
            "stage": 3,
            "unlockAffinity": 70,
            "title": "同心 · 大荒共武",
            "narrative": "雷鸣滚过幽谷断崖，秦烈与你击掌为誓，声震松林：“生死交付的后背最是难得！管它是三境镇关王还是吞天饕餮，咱们兄弟合力，一箭定乾坤！”"
          }
        ]
      },
      {
        "id": "lu_qingzhou",
        "name": "陆轻舟",
        "title": "四海军械行商",
        "group": "five_heroes",
        "isPlayableHero": false,
        "building": "青松村·山脚军械柜",
        "themeColor": "#63b3ed",
        "portraitKey": "portraits/lu_qingzhou.png",
        "voiceHookKey": "voices/lu_qingzhou_3s.mp3",
        "themeTrackKey": "ost/char_lu_qingzhou_30s.mp3",
        "bio": "游走大荒各镇的潇洒游商，专营凶兽境与荒神境品阶的蓝黄良弓劲弩，亦常联络江湖侠客为猎手提供赏金援手。",
        "bondPassives": {
          "confidant": "知己绝学·观风行舟：猎场实时横风对飞箭的偏折降低22%",
          "soulmate": "同心绝学·四海定风：猎场横风偏折降低40%，军械柜购置猎金省10%"
        },
        "bondStories": [
          {
            "stage": 1,
            "unlockAffinity": 0,
            "title": "初识 · 青松相逢",
            "narrative": "驼铃清脆入村，陆轻舟折扇轻摇，指着满柜精良劲弩笑道：“陆某行商四海，最喜结交真本事的猎家。你在山中若遇箭囊告急，只管放响哨，陆某必遣侠客飞援！”"
          },
          {
            "stage": 2,
            "unlockAffinity": 30,
            "title": "知己 · 把酒论猎",
            "narrative": "夜宿商队帐下，陆轻舟取出一枚定风铜羽赠你：“常年泛舟渡雪岭，最懂朔风脾性。将这枚定风尾翎嵌于箭杆，任它雪巅狂风呼啸，你的飞箭亦稳若轻舟破浪。”"
          },
          {
            "stage": 3,
            "unlockAffinity": 70,
            "title": "同心 · 大荒共武",
            "narrative": "陆轻舟合上账册，将四海商盟的金字腰牌拍在你案前：“千金易得，侠义难求！往后军械柜上等好货皆按盟内底价予你，大荒风浪，陆某与君同舟共济！”"
          }
        ]
      },
      {
        "id": "xiao_hanyi",
        "name": "萧寒衣",
        "title": "雪岭孤峰剑客",
        "group": "five_heroes",
        "isPlayableHero": false,
        "building": "绝顶孤峰·名士奇遇",
        "themeColor": "#a3bffa",
        "portraitKey": "portraits/xiao_hanyi.png",
        "voiceHookKey": "voices/xiao_hanyi_3s.mp3",
        "themeTrackKey": "ost/char_xiao_hanyi_30s.mp3",
        "bio": "独行风雪之巅的冷峻剑客，重剑无锋而眼力如电，偶于首领战后现身指点猎手以剑意淬炼破甲箭锋。",
        "bondPassives": {
          "confidant": "知己绝学·孤峰剑意：命中要害时的暴击倍率额外提升0.20倍",
          "soulmate": "同心绝学·无锋破势：要害暴击倍率提升0.42倍，破甲穿透+4"
        },
        "bondStories": [
          {
            "stage": 1,
            "unlockAffinity": 0,
            "title": "初识 · 青松相逢",
            "narrative": "绝顶寒岩孤松独立，萧寒衣负玄铁重剑迎风而立，目光冷冽：“剑走一线，箭亦同源。方才你破金雕王俯冲那一箭尚差三分杀伐决断，明日风雪时再来试过。”"
          },
          {
            "stage": 2,
            "unlockAffinity": 30,
            "title": "知己 · 把酒论猎",
            "narrative": "雪夜孤峰残火旁，萧寒衣罕见地倾出一盏烈酒，以指代剑在冰面划出一道寒芒：“看清了，巨兽旧力已尽新力未生之刹那，便是无坚不摧的命门所在。”"
          },
          {
            "stage": 3,
            "unlockAffinity": 70,
            "title": "同心 · 大荒共武",
            "narrative": "剑鸣铮然彻响云霄，萧寒衣并指抹过你的三棱箭簇，寒霜剑气凝而不散：“萧某独行十载，今日方逢对手亦逢挚友。携我这一缕孤峰剑意，天下重甲皆如朽木！”"
          }
        ]
      },
      {
        "id": "tieshou_laohu",
        "name": "铁手老胡",
        "title": "百炼玄铁匠师",
        "group": "five_heroes",
        "isPlayableHero": false,
        "building": "青松村·铁手老胡铁匠铺",
        "themeColor": "#ed8936",
        "portraitKey": "portraits/tieshou_laohu.png",
        "voiceHookKey": "voices/tieshou_laohu_3s.mp3",
        "themeTrackKey": "ost/char_tieshou_laohu_30s.mp3",
        "bio": "打铁四十载的火炉宗师，只在凶兽境与荒神境试炼开启炉火，能将闲置蓝黄装备熔炼为玄铁精粹并按古图谱锻造神兵。",
        "bondPassives": {
          "confidant": "知己绝学·熟铁省炭：铁匠铺图谱锻造所需猎金消耗降低20%",
          "soulmate": "同心绝学·炉火纯青：图谱锻造猎金消耗降低35%，熔炼装备额外多得1枚精粹"
        },
        "bondStories": [
          {
            "stage": 1,
            "unlockAffinity": 0,
            "title": "初识 · 青松相逢",
            "narrative": "炉火映红虬结铁臂，老胡一锤砸落火星四溅，瓮声道：“凡尘猎户用老桑木弓便够，既敢闯凶兽境与荒神境，便把山里打来的残兵古谱交予老胡，定不辱没好钢！”"
          },
          {
            "stage": 2,
            "unlockAffinity": 30,
            "title": "知己 · 把酒论猎",
            "narrative": "炉炭微红，老胡摩挲着半卷上古锻造残图叹道：“好兵器七分靠淬火，三分靠用兵之人的胆魄。你珍惜每一把出炉猎弓，往后开炉炭火工钱，老胡替你省下！”"
          },
          {
            "stage": 3,
            "unlockAffinity": 70,
            "title": "同心 · 大荒共武",
            "narrative": "赤金铁水倾入寒泉，龙吟般的淬火声响彻青松村。老胡双手托起神弓朗笑：“老夫打铁四十载，毕生心血尽在这一炉百炼真章！拿去射落那荒古凶兽，扬我青松威名！”"
          }
        ]
      },
      {
        "id": "river_fisher",
        "name": "江畔渔翁",
        "title": "寒江观风隐士",
        "group": "five_heroes",
        "isPlayableHero": false,
        "building": "青松村·古渡鱼篓",
        "themeColor": "#4fd1c5",
        "portraitKey": "portraits/river_fisher.png",
        "voiceHookKey": "voices/river_fisher_3s.mp3",
        "themeTrackKey": "ost/char_river_fisher_30s.mp3",
        "bio": "披蓑戴笠独钓寒江的世外高人，掌管村口古渡鱼篓，能以狩猎副产炙制行军鱼干增益，亦可揉制特产灵饵直通《黄河古渡垂钓》。",
        "bondPassives": {
          "confidant": "知己绝学·巧手揉饵：古渡鱼篓揉制跨游灵饵有35%几率触发暴击双倍产出",
          "soulmate": "同心绝学·烟波钓叟：跨游灵饵双倍产出率升至65%，兑换鱼干额外附带+4伤害"
        },
        "bondStories": [
          {
            "stage": 1,
            "unlockAffinity": 0,
            "title": "初识 · 青松相逢",
            "narrative": "古渡芦苇摇雪，渔翁收起青竹钓竿，揭开炭火上滋滋作响的黄河鲤脯笑道：“山猎与江钓本是一脉相承，一个候林风，一个看水纹。尝尝老朽炙的听风鱼干？”"
          },
          {
            "stage": 2,
            "unlockAffinity": 30,
            "title": "知己 · 把酒论猎",
            "narrative": "扁舟夜泊古渡口，渔翁将山林蛇胆与野兔肝泥按古方揉合，奇香引得江面锦鲤翻跃：“小友不贪渔猎竭泽之利，深合天道。老朽传你一手秘揉法，一份山材可化双份奇饵！”"
          },
          {
            "stage": 3,
            "unlockAffinity": 70,
            "title": "同心 · 大荒共武",
            "narrative": "万里黄河晨曦浩荡，渔翁解下随身紫竹鱼篓与你相赠：“山海有尽而江湖无穷！无论你在青松林挽弓射猎，还是赴黄河古渡垂纶钓王，老朽这烟波浩气永伴君侧！”"
          }
        ]
      }
    ]
  },
  "dialogues": {
    "schemaVersion": "1.0.0",
    "zeroUgcCompliant": true,
    "onboardingSteps": [
      {
        "step": 1,
        "title": "壹 · 指尖拉弓与凝神破招",
        "summary": "按住猎场拖动瞄准（准心自动上移五十六尺距绝不挡手），0.34秒满弦重射，轻点亦可快射。按住右下角【凝神屏息】消耗丹田内力锁稳呼吸微摆并开启微幅慢动作；射中红圈要害触发2.2倍暴击并打断镇关首领扑击！"
      },
      {
        "step": 2,
        "title": "贰 · 凡尘境休闲与凶兽荒神刷宝",
        "summary": "【凡尘境】纯粹练箭猎肉攒内力，100%掉落白装，已穿戴的蓝黄暗金与护身符会自动标灰封印但绝不丢失；切换【凶兽境/荒神境】立即恢复词缀，解锁老胡铁匠铺、护身符专袋、名士奇遇、暗金通天光柱与第四十重终极首领【吞天饕餮】！"
      },
      {
        "step": 3,
        "title": "叁 · 卖肉服丹与双线跨游",
        "summary": "回村进【山脚杂货铺】：找郑庖丁一键卖肉换猎金，在白鹤药篓服食蛇胆/熊胆永久涨丹田内力上限，将山珍存入苏月娘【御膳冰窖】或找江畔渔翁【古渡鱼篓】换鱼干增益、封存特产钓饵跨游戏共享！"
      }
    ],
    "suYueniangComfort": {
      "speakerId": "su_yueniang",
      "speakerName": "苏月娘",
      "greeting": "山里风寒露重，胜败原是猎家常事。快坐下喝碗驱寒姜汤暖暖手，月娘给你备了一束新削的雕翎羽箭，歇口气咱们再进山！",
      "options": [
        {
          "id": "comfort_opt_1",
          "btnText": "多谢月娘热汤，我这就重整旗鼓",
          "reply": "这就对了！留得青山在，那镇关巨兽跑不了，这8支精羽箭且收好。",
          "rewardArrows": 8,
          "rewardGold": 6
        },
        {
          "id": "comfort_opt_2",
          "btnText": "方才差一点便点破它要害，下回定成",
          "reply": "我就知道你眼力最准！出猎前不妨去清茗妹子茶馆饮盏稳弓茶，这束羽箭拿去添满箭囊。",
          "rewardArrows": 10,
          "rewardGold": 0
        },
        {
          "id": "comfort_opt_3",
          "btnText": "先把本局猎获卖好整备一番",
          "reply": "稳扎稳打才是老猎手风范。拿上这6支箭和一点碎银，去孙掌柜那儿瞧瞧吧！",
          "rewardArrows": 6,
          "rewardGold": 10
        }
      ]
    },
    "shenQingmingTeahouse": {
      "speakerId": "shen_qingming",
      "speakerName": "沈清茗",
      "greeting": "山岚初散，炉水正沸。出猎前点一盏新茶可助凝神洞微；若雅兴正浓，也可与清茗斗茶三题，十五秒全对便奉上免费佳茗。",
      "teaMenu": [
        {
          "id": "tea_steady",
          "name": "云雾毛峰 · 稳弓盏",
          "cost": 18,
          "buffDesc": "下一局准心呼吸微摆降低50%，丹田内力自然恢复加快40%",
          "effects": {
            "swayMult": 0.5,
            "qiRegenBonus": 4,
            "critBonus": 0,
            "mfBonus": 0,
            "armorPenBonus": 0
          }
        },
        {
          "id": "tea_crit",
          "name": "武夷岩骨 · 破绽盏",
          "cost": 24,
          "buffDesc": "下一局要害暴击倍率额外+0.35倍，且附带+6破甲穿透",
          "effects": {
            "swayMult": 1.0,
            "qiRegenBonus": 0,
            "critBonus": 0.35,
            "mfBonus": 0,
            "armorPenBonus": 6
          }
        },
        {
          "id": "tea_mf",
          "name": "金骏灵芽 · 寻珍盏",
          "cost": 28,
          "buffDesc": "下一局茶韵增益寻宝率临时提升+35%，助爆精品暗金",
          "effects": {
            "swayMult": 1.0,
            "qiRegenBonus": 0,
            "critBonus": 0,
            "mfBonus": 35,
            "armorPenBonus": 0
          }
        }
      ],
      "quizDurationSec": 15,
      "teaQuizBank": [
        {
          "qId": "q1",
          "question": "《茶经》有云“茶圣”乃唐代哪位高士？",
          "optA": "陆羽",
          "optB": "卢仝",
          "answer": "A"
        },
        {
          "qId": "q2",
          "question": "宋代点茶斗茶时，以汤花色泽何者为上品？",
          "optA": "鲜白咬盏久聚不散",
          "optB": "赤暗速散露水痕",
          "answer": "A"
        },
        {
          "qId": "q3",
          "question": "《茶经》论煮茶之水，品第最高者为何水？",
          "optA": "江河急流之水",
          "optB": "山泉乳石漫流之水",
          "answer": "B"
        },
        {
          "qId": "q4",
          "question": "煎茶三沸之中，最宜投茶入釜的是哪一沸？",
          "optA": "二沸边缘如涌泉连珠时",
          "optB": "三沸腾波鼓浪水老之后",
          "answer": "A"
        },
        {
          "qId": "q5",
          "question": "青松村茶馆点茶所用“建盏”，其胎釉特色是？",
          "optA": "薄胎白瓷透影",
          "optB": "厚胎黑釉兔毫保温",
          "answer": "B"
        },
        {
          "qId": "q6",
          "question": "猎手进绝顶雪山御寒醒神，更宜饮用何类发酵温润之茶？",
          "optA": "红茶与岩茶",
          "optB": "生晒寒凉苦丁",
          "answer": "A"
        }
      ]
    },
    "baiZhiHerbarium": {
      "speakerId": "bai_zhi",
      "speakerName": "白芷",
      "greeting": "药圃晨露随山中时辰凝结，记得常来采收灵草补贴行囊。我新整理了八卷《山海本草》，点选书签即可翻阅。",
      "entries": [
        {
          "index": 1,
          "title": "卷壹 · 翠翼蛇胆",
          "origin": "迷雾深林 · 翠翼鸣蛇",
          "effect": "白鹤药篓服食可永久提升丹田内力上限+8",
          "lore": "鸣蛇生四翼而音如磬，其胆澄碧清凉。猎手内服可扩充丹田气海，拉弓凝神屏息愈发绵长。"
        },
        {
          "index": 2,
          "title": "卷贰 · 玄铁熊胆",
          "origin": "三境镇关首领必掉珍药",
          "effect": "白鹤药篓服食可永久提升丹田内力上限+18",
          "lore": "唯镇守一方的山海兽王方能凝结金纹灵胆，药力雄浑醇厚，一粒足抵寻常山参十载苦修。"
        },
        {
          "index": 3,
          "title": "卷叁 · 云雾古松珀",
          "origin": "迷雾深林千年松脂",
          "effect": "安神定志，制弓弦良材",
          "lore": "深林丁达尔金光常年照射之老松脂化石，老胡常取其粉末涂抹弓弦，雨雾天亦不松弛。"
        },
        {
          "index": 4,
          "title": "卷肆 · 冰脊雪莲蕊",
          "origin": "绝顶雪山悬崖",
          "effect": "驱寒活络，稳固指尖准度",
          "lore": "盛开于狂风凛冽的苍穹金雕巢畔，岩羊偶食其叶便能于百丈冰壁如履平地。"
        },
        {
          "index": 5,
          "title": "卷伍 · 赤羽火绒草",
          "origin": "赤羽毕方栖息古木",
          "effect": "温煦经脉，制火箭引信",
          "lore": "毕方灵禽掠过之处，枯枝生出赤色绒草，握于掌中暖若怀炉，最克雪岭寒霜。"
        },
        {
          "index": 6,
          "title": "卷陆 · 幽谷青荧芝",
          "origin": "神农幽谷断崖暗雾",
          "effect": "夜视明目，洞察林间破绽",
          "lore": "灯笼木客所提青灯，实为采摘幽谷青荧灵芝所照，幽暗之中微光清澈不灭。"
        },
        {
          "index": 7,
          "title": "卷柒 · 神农金钗斛",
          "origin": "神农幽谷绝壁石缝",
          "effect": "生津益气，迅捷回气",
          "lore": "相传炎帝尝百草时遗落石壁的仙株，沈清茗偶取一瓣入茶，回甘经久不绝。"
        },
        {
          "index": 8,
          "title": "卷捌 · 青丘九叶兰",
          "origin": "秘林奇遇瑞草",
          "effect": "聚拢山泽吉运，提升寻宝感知",
          "lore": "灵狐踏足之处方吐幽芳，古籍载佩其叶者入山猎宝，常遇琥珀金光冲霄之瑞兆。"
        }
      ]
    },
    "encounters": {
      "triggerChanceOnBossWin": 0.18,
      "pool": [
        {
          "id": "enc_qingqiu_fox",
          "speakerId": "qingqiu_fox",
          "speakerName": "青丘灵狐",
          "title": "秘林仙踪 · 青丘灵狐赐福",
          "narrative": "林间薄雾忽化鎏金瑞霭，一袭雪尾灵狐踏叶而至，眸若秋水微弯：“好俊的一手破招箭法！惊退巨兽护住山林安宁，本仙便赠你一桩机缘，且凭本心择一吧——”",
          "options": [
            {
              "id": "fox_bless_charm",
              "btnText": "祈求【山海灵符】（获赠高品寻宝护身符+60猎金）",
              "effectType": "grant_charm_and_gold",
              "gold": 60,
              "toast": "灵狐轻拂衣袖，一枚温润护身符与60猎金落入囊中！"
            },
            {
              "id": "fox_bless_mf",
              "btnText": "祈求【吉星开窍】（下一局茶韵增益寻宝率暴涨+50%）",
              "effectType": "next_round_mf",
              "mfBonus": 50,
              "toast": "金光萦绕双眸，下一局出猎寻宝率+50%！"
            },
            {
              "id": "fox_bless_qi",
              "btnText": "祈求【仙露灌顶】（永久提升丹田内力上限+15）",
              "effectType": "permanent_qi_cap",
              "qiBonus": 15,
              "toast": "仙露入喉百脉俱通，丹田内力上限永久+15！"
            }
          ]
        },
        {
          "id": "enc_xiao_hanyi",
          "speakerId": "xiao_hanyi",
          "speakerName": "萧寒衣",
          "title": "孤峰论武 · 萧寒衣指点",
          "narrative": "朔风忽止，孤岩之上一位黑衣负剑客抱拳颔首：“方才震退镇关兽王那一箭，颇有重剑破甲之神韵。萧某这有几分武道心得，愿助你一臂之力——”",
          "options": [
            {
              "id": "xiao_bless_edge",
              "btnText": "请教【剑意淬箭】（下一局伤害+20、破甲+10）",
              "effectType": "next_round_atk_pen",
              "atkBonus": 20,
              "armorPenBonus": 10,
              "toast": "寒芒附于箭簇，下一局基础伤害+20、破甲+10！"
            },
            {
              "id": "xiao_bless_forge",
              "btnText": "受赠【百炼资材】（获赠玄铁精粹×4 与羽箭×25）",
              "effectType": "grant_essence_arrows",
              "essence": 4,
              "arrows": 25,
              "toast": "获赠玄铁精粹×4、精制羽箭×25！"
            },
            {
              "id": "xiao_bless_bounty",
              "btnText": "笑纳【游侠赏金】（获赠猎金88两）",
              "effectType": "grant_gold",
              "gold": 88,
              "toast": "萧寒衣掷来一袋沉甸甸的纹银，猎金+88！"
            }
          ]
        }
      ]
    },
    "campGreetings": {
      "heroine_archer": {
        "quote": "弓弦已校准，风向正清明。今日进哪一境试箭？",
        "btn": "切换由云惊鸿出战"
      },
      "hero_hunter": {
        "quote": "铁胎重弓在手，管叫那镇关巨兽有来无回！",
        "btn": "切换由秦烈出战"
      },
      "su_yueniang": {
        "quote": "御膳冰窖寒冰充足，打着上好鹿肉熊掌尽管送来封存，日后在御膳江湖也能派大用场呢！",
        "btn": "前往山脚杂货铺与冰窖"
      },
      "shen_qingming": {
        "quote": "水沸茶香，来饮一盏云雾毛峰再入山吧。",
        "btn": "前往清风茶馆"
      },
      "bai_zhi": {
        "quote": "蛇胆与熊胆切莫轻易贱卖了，拿去白鹤药篓服食可永久壮大丹田内力呢。",
        "btn": "前往山林药圃"
      },
      "qingqiu_fox": {
        "quote": "唯有踏入凶兽境或荒神境猎场震退镇关首领的勇者，方有18%机缘在林深处与我相逢。",
        "btn": "记下奇遇机缘"
      },
      "lu_qingzhou": {
        "quote": "凡尘境试炼只用平价白装便够；若开了凶兽境与荒神境门禁，来我军械柜挑几件趁手蓝黄劲弩！",
        "btn": "前往军械杂货铺"
      },
      "xiao_hanyi": {
        "quote": "赤焰雪怪王最忌死盯不放，瞄准逾九分息它必翻滚闪避——预判落点或碎其飞石方是正途。",
        "btn": "铭记破招剑诀"
      },
      "tieshou_laohu": {
        "quote": "凶兽境与荒神境打出的闲置蓝黄装别扔，拿来老胡炉子里熔成玄铁精粹，配上首领掉的图谱给你打神兵！",
        "btn": "前往百炼铁匠铺"
      },
      "river_fisher": {
        "quote": "猎得的兔肉山珍可来老朽【古渡鱼篓】炙成行军鱼干增益，亦可揉成秘制灵饵封存，泛舟《黄河古渡垂钓》时直接开竿！",
        "btn": "前往古渡鱼篓"
      }
    },
    "riverFisherFishery": {
      "speakerId": "river_fisher",
      "speakerName": "江畔渔翁",
      "greeting": "蓑衣沾山雾，竹篓盛江风。老朽这【古渡鱼篓】既收山林猎获炙烤行军鱼干助你稳弓破甲，亦可将大荒奇珍揉成秘饵封入跨游鱼篓，待你泛舟《黄河古渡垂钓》时直接取用下竿！",
      "jerkyRecipes": [
        {
          "id": "jerky_whitefish_wind",
          "name": "古渡炙白条 · 听风鱼干",
          "costItemId": "meat_hare",
          "costItemName": "兔肉",
          "costQty": 2,
          "buffDesc": "茶韵增益：下一局准心呼吸微摆降低35%，基础伤害+10，丹田回气+4",
          "effects": {
            "swayMult": 0.65,
            "qiRegenBonus": 4,
            "critBonus": 0,
            "mfBonus": 0,
            "atkBonus": 10,
            "armorPenBonus": 0
          }
        },
        {
          "id": "jerky_carp_armor",
          "name": "黄河熏鲤脯 · 破甲鱼干",
          "costItemId": "meat_boar",
          "costItemName": "山猪肉",
          "costQty": 2,
          "buffDesc": "茶韵增益：下一局基础伤害+12、破甲穿透+12、要害暴击倍率+0.25倍",
          "effects": {
            "swayMult": 1.0,
            "qiRegenBonus": 0,
            "critBonus": 0.25,
            "mfBonus": 0,
            "atkBonus": 12,
            "armorPenBonus": 12
          }
        },
        {
          "id": "jerky_golden_mf",
          "name": "龙门金鳞鲊 · 寻珍鱼干",
          "costItemId": "meat_deer",
          "costItemName": "极品鹿肉",
          "costQty": 1,
          "buffDesc": "茶韵增益：下一局基础伤害+14、寻宝率提升+40%，助猎暗金奇珍",
          "effects": {
            "swayMult": 1.0,
            "qiRegenBonus": 0,
            "critBonus": 0,
            "mfBonus": 40,
            "atkBonus": 14,
            "armorPenBonus": 0
          }
        }
      ],
      "baitRecipes": [
        {
          "id": "bait_recipe_musk_liver",
          "costItemId": "meat_hare",
          "costItemName": "兔肉",
          "costQty": 1,
          "outputBaitId": "bait_musk_liver",
          "outputName": "山海麝香肝饵",
          "outputQty": 2,
          "rarity": "magic",
          "desc": "耗兔肉×1揉制2份山海麝香肝饵，封入矩阵共享鱼篓供《黄河古渡垂钓》使用"
        },
        {
          "id": "bait_recipe_jade_gall",
          "costItemId": "herb_snake_gall",
          "costItemName": "蛇胆",
          "costQty": 1,
          "outputBaitId": "bait_jade_gall",
          "outputName": "碧鳞灵胆钓饵",
          "outputQty": 2,
          "rarity": "rare",
          "desc": "耗蛇胆×1秘炼2份碧鳞灵胆钓饵，封入矩阵共享鱼篓供《黄河古渡垂钓》钓取珍鳞"
        },
        {
          "id": "bait_recipe_beast_king",
          "costItemId": "meat_boss_prime",
          "costItemName": "首领异兽肉",
          "costQty": 1,
          "outputBaitId": "bait_beast_king",
          "outputName": "荒古兽王浓腥饵",
          "outputQty": 3,
          "rarity": "unique",
          "desc": "耗首领异兽肉×1精炼3份荒古兽王浓腥饵，封入共享鱼篓召唤古渡镇河鱼王"
        }
      ]
    },
    "bonfireNightTalks": {
      "triggerChance": 0.42,
      "pool": [
        {
          "charId": "heroine_archer",
          "title": "青松篝火 · 云惊鸿校箭夜话",
          "narrative": "收队归村，松脂篝火噼啪微鸣。云惊鸿正坐在青石上削制雕翎，见你归来便递过半壶清酒：“方才林中风急，看你收弦利落，可有心得与我印证？”",
          "options": [
            {
              "id": "bf_heroine_1",
              "btnText": "与她切磋听风辨位之术（羁绊+18 · 赠护身符碎片×1）",
              "affinityGain": 18,
              "rewardGold": 0,
              "rewardCharmFrag": 1,
              "reply": "云惊鸿眸光一亮，与你对校箭道良久，临别赠你一枚家传古玉灵符残片！"
            },
            {
              "id": "bf_heroine_2",
              "btnText": "替她分拣上好雁翎修补箭羽（羁绊+15 · 赠猎金+26）",
              "affinityGain": 15,
              "rewardGold": 26,
              "rewardCharmFrag": 0,
              "reply": "两人合力束好三十支新箭，云惊鸿将一袋猎门赏银分予你作修弓资费。"
            },
            {
              "id": "bf_heroine_3",
              "btnText": "共烤山野鲜肉畅谈大荒风物（羁绊+14 · 赠麝香肝饵×2）",
              "affinityGain": 14,
              "rewardGold": 0,
              "rewardBaitId": "bait_musk_liver",
              "rewardBaitQty": 2,
              "reply": "肉香四溢，云惊鸿将剩下的余料按猎门古法揉成两份山海麝香肝饵交予你。"
            }
          ]
        },
        {
          "charId": "su_yueniang",
          "title": "青松篝火 · 苏月娘温汤夜话",
          "narrative": "客栈门前挑起暖红灯笼，苏月娘守着砂锅小火慢煨山珍，笑盈盈招手：“算准你这会儿收队，快来尝尝新炖的桂圆鹿肉羹可还合口？”",
          "options": [
            {
              "id": "bf_yueniang_1",
              "btnText": "帮月娘劈柴添火看顾砂锅（羁绊+18 · 赠猎金+30）",
              "affinityGain": 18,
              "rewardGold": 30,
              "rewardCharmFrag": 0,
              "reply": "苏月娘笑得眉眼弯弯，塞给你三十枚碎银添置出猎行装！"
            },
            {
              "id": "bf_yueniang_2",
              "btnText": "请教御膳冰窖山珍封鲜秘诀（羁绊+16 · 赠碧鳞钓饵×1）",
              "affinityGain": 16,
              "rewardGold": 0,
              "rewardBaitId": "bait_jade_gall",
              "rewardBaitQty": 1,
              "reply": "苏月娘细述寒冰窖藏之法，并取出一枚封存完好的碧鳞灵胆钓饵相赠。"
            },
            {
              "id": "bf_yueniang_3",
              "btnText": "倾听她讲述昔年京华江湖旧事（羁绊+20 · 赠护身符碎片×1）",
              "affinityGain": 20,
              "rewardGold": 0,
              "rewardCharmFrag": 1,
              "reply": "夜风微凉而人心温热，苏月娘从妆匣取出一枚祈福灵符残片祝你出入平安。"
            }
          ]
        },
        {
          "charId": "shen_qingming",
          "title": "青松篝火 · 沈清茗松风煮茗",
          "narrative": "篝火旁另支起一只小巧风炉，沈清茗正以松枝细火候汤，茶烟袅袅：“山间夜露寒重，正好试一试新采的雨前岩茶，请入席共饮。”",
          "options": [
            {
              "id": "bf_qingming_1",
              "btnText": "辨听二沸泉声助她把握火候（羁绊+20 · 赠护身符碎片×1）",
              "affinityGain": 20,
              "rewardGold": 0,
              "rewardCharmFrag": 1,
              "reply": "茶汤鲜白甘冽，沈清茗欣然赞叹知音难觅，赠你一枚茶寮古玉灵符碎片！"
            },
            {
              "id": "bf_qingming_2",
              "btnText": "分享今日三境山泉水脉见闻（羁绊+15 · 赠猎金+28）",
              "affinityGain": 15,
              "rewardGold": 28,
              "rewardCharmFrag": 0,
              "reply": "沈清茗提笔录下泉脉方位，奉上二十八猎金酬谢你的山林向导之功。"
            },
            {
              "id": "bf_qingming_3",
              "btnText": "以茶渣拌合山果揉制清香鱼饵（羁绊+15 · 赠麝香肝饵×2）",
              "affinityGain": 15,
              "rewardGold": 0,
              "rewardBaitId": "bait_musk_liver",
              "rewardBaitQty": 2,
              "reply": "灵茶清香去腥提鲜，制得两份上佳灵饵，可封入古渡鱼篓备用。"
            }
          ]
        },
        {
          "charId": "bai_zhi",
          "title": "青松篝火 · 白芷灯下晒药",
          "narrative": "药篓散发阵阵清苦草木香，白芷借着篝火余温烘烤刚采的灵草，轻声唤住你：“今日入山可有受风寒？过来烤烤火，顺道帮我认一株奇草吧。”",
          "options": [
            {
              "id": "bf_baizhi_1",
              "btnText": "细述幽谷异兽栖息处的伴生灵草（羁绊+19 · 赠护身符碎片×1）",
              "affinityGain": 19,
              "rewardGold": 0,
              "rewardCharmFrag": 1,
              "reply": "白芷欢喜地补全一页《山海本草》，将采药拾得的古灵符碎片赠予你！"
            },
            {
              "id": "bf_baizhi_2",
              "btnText": "帮她研磨药臼分装行军药散（羁绊+16 · 赠猎金+26）",
              "affinityGain": 16,
              "rewardGold": 26,
              "rewardCharmFrag": 0,
              "reply": "药散分装妥当，白芷将药铺结余的二十六猎金塞进你行囊。"
            },
            {
              "id": "bf_baizhi_3",
              "btnText": "讨教以草药清香调配寒潭钓饵（羁绊+15 · 赠碧鳞钓饵×1）",
              "affinityGain": 15,
              "rewardGold": 0,
              "rewardBaitId": "bait_jade_gall",
              "rewardBaitQty": 1,
              "reply": "白芷佐以百草晨露为你炼成一份碧鳞灵胆钓饵，清香袭人。"
            }
          ]
        },
        {
          "charId": "qingqiu_fox",
          "title": "青松篝火 · 青丘灵狐踏月来访",
          "narrative": "村外古松枝头忽落点点金芒，青丘灵狐凭空倚坐石畔，笑吟吟望着篝火：“闻见你行囊中沾着大荒灵韵，特来瞧瞧是哪位有缘人满载而归。”",
          "options": [
            {
              "id": "bf_fox_1",
              "btnText": "奉上山间甜果共赏青松明月（羁绊+20 · 赠护身符碎片×1）",
              "affinityGain": 20,
              "rewardGold": 0,
              "rewardCharmFrag": 1,
              "reply": "灵狐欣然颔首，袖间飞出一枚流光溢彩的灵符碎片落入你掌心！"
            },
            {
              "id": "bf_fox_2",
              "btnText": "请教寻觅招财赤狸与秘宝气机（羁绊+16 · 赠猎金+35）",
              "affinityGain": 16,
              "rewardGold": 35,
              "rewardCharmFrag": 0,
              "reply": "青丘灵狐轻叩指尖，一缕金风卷来三十五猎金瑞彩！"
            },
            {
              "id": "bf_fox_3",
              "btnText": "求取一缕仙泽点化跨游奇饵（羁绊+16 · 赠碧鳞钓饵×1）",
              "affinityGain": 16,
              "rewardGold": 0,
              "rewardBaitId": "bait_jade_gall",
              "rewardBaitQty": 1,
              "reply": "瑞气凝珠化作一枚碧鳞灵胆钓饵，入水必引大鱼争食。"
            }
          ]
        },
        {
          "charId": "hero_hunter",
          "title": "青松篝火 · 秦烈炙肉论弓",
          "narrative": "篝火正旺，秦烈架起整块野山猪肉烤得金黄滋油，见你走近便豪爽拍石相邀：“来得正好！独自饮酒无趣，快坐下与某痛饮三碗！”",
          "options": [
            {
              "id": "bf_qinlie_1",
              "btnText": "与他扳腕角力印证重弓臂力（羁绊+18 · 赠护身符碎片×1）",
              "affinityGain": 18,
              "rewardGold": 0,
              "rewardCharmFrag": 1,
              "reply": "两人势均力敌酣畅大笑，秦烈将边塞旧藏的一枚护身符残片豪气相赠！"
            },
            {
              "id": "bf_qinlie_2",
              "btnText": "共商三境镇关首领破甲战法（羁绊+16 · 赠猎金+28）",
              "affinityGain": 16,
              "rewardGold": 28,
              "rewardCharmFrag": 0,
              "reply": "推演战阵大有所获，秦烈分你二十八猎金共备明日箭矢。"
            },
            {
              "id": "bf_qinlie_3",
              "btnText": "切下炙肉边角同制浓香猎饵（羁绊+15 · 赠麝香肝饵×2）",
              "affinityGain": 15,
              "rewardGold": 0,
              "rewardBaitId": "bait_musk_liver",
              "rewardBaitQty": 2,
              "reply": "炙脂浓香扑鼻，眨眼便揉妥两份山海麝香肝饵。"
            }
          ]
        },
        {
          "charId": "lu_qingzhou",
          "title": "青松篝火 · 陆轻舟夜算行商",
          "narrative": "陆轻舟拨弄紫檀算盘，篝火将他潇洒身影拉长。他抬眼一笑，抛来一壶江南花雕：“今日山中收获颇丰吧？来听听四海商道上的新鲜传闻！”",
          "options": [
            {
              "id": "bf_qingzhou_1",
              "btnText": "探讨雪山朔风流向与行商栈道（羁绊+19 · 赠护身符碎片×1）",
              "affinityGain": 19,
              "rewardGold": 0,
              "rewardCharmFrag": 1,
              "reply": "陆轻舟抚掌称妙，当即从锦囊取出一枚西域古商队流传的护身符碎片赠你！"
            },
            {
              "id": "bf_qingzhou_2",
              "btnText": "替商队清点一批山林羽箭成色（羁绊+15 · 赠猎金+36）",
              "affinityGain": 15,
              "rewardGold": 36,
              "rewardCharmFrag": 0,
              "reply": "你眼力毒辣分出上等好箭，陆轻舟爽快奉上三十六猎金红利！"
            },
            {
              "id": "bf_qingzhou_3",
              "btnText": "品鉴他自黄河渡口捎来的秘饵香料（羁绊+16 · 赠麝香肝饵×2）",
              "affinityGain": 16,
              "rewardGold": 0,
              "rewardBaitId": "bait_musk_liver",
              "rewardBaitQty": 2,
              "reply": "陆轻舟大方赠你两份秘香调制的山海麝香肝饵，嘱你日后去古渡试试手气。"
            }
          ]
        },
        {
          "charId": "xiao_hanyi",
          "title": "青松篝火 · 萧寒衣拭剑观火",
          "narrative": "离人群稍远的松影下，萧寒衣静坐擦拭玄铁重剑，火光映在剑脊凝如霜雪。察觉你的脚步，他微微颔首：“坐。心静之时，最宜磨砺锋芒。”",
          "options": [
            {
              "id": "bf_hanyi_1",
              "btnText": "闭目凝神与他共悟一击必破之剑意（羁绊+20 · 赠护身符碎片×1）",
              "affinityGain": 20,
              "rewardGold": 0,
              "rewardCharmFrag": 1,
              "reply": "松涛飒然如剑鸣，萧寒衣起身离去前留下一枚凛冽剑痕灵符残片！"
            },
            {
              "id": "bf_hanyi_2",
              "btnText": "以青石砥砺重剑与三棱铁簇（羁绊+16 · 赠猎金+30）",
              "affinityGain": 16,
              "rewardGold": 30,
              "rewardCharmFrag": 0,
              "reply": "锋刃寒芒倍增，萧寒衣将悬赏巨兽所得的三十猎金分予你。"
            },
            {
              "id": "bf_hanyi_3",
              "btnText": "温一壶烈酒敬孤峰剑客风骨（羁绊+16 · 赠碧鳞钓饵×1）",
              "affinityGain": 16,
              "rewardGold": 0,
              "rewardBaitId": "bait_jade_gall",
              "rewardBaitQty": 1,
              "reply": "萧寒衣一饮而尽，回赠你在寒潭绝壁拾得的一份碧鳞灵胆钓饵。"
            }
          ]
        },
        {
          "charId": "tieshou_laohu",
          "title": "青松篝火 · 铁手老胡煨炭话锻",
          "narrative": "打铁炉刚封了夜火，铁手老胡拎着酒葫芦坐到篝火边歇凉，蒲扇般的大手招呼道：“好小子，今日射得尽兴否？陪老胡喝两口解解乏！”",
          "options": [
            {
              "id": "bf_laohu_1",
              "btnText": "请教赤金炉温与百炼落锤诀窍（羁绊+20 · 赠护身符碎片×1）",
              "affinityGain": 20,
              "rewardGold": 0,
              "rewardCharmFrag": 1,
              "reply": "老胡眉飞色舞倾囊相授，顺手把炉底淬炼出的一枚灵符碎片拍进你手里！"
            },
            {
              "id": "bf_laohu_2",
              "btnText": "帮老胡搬运风箱玄铁矿料（羁绊+16 · 赠猎金+32）",
              "affinityGain": 16,
              "rewardGold": 32,
              "rewardCharmFrag": 0,
              "reply": "老胡哈哈大笑赞你气力过人，硬塞给你三十二猎金买酒吃肉！"
            },
            {
              "id": "bf_laohu_3",
              "btnText": "用炉灰余温慢烘山野肉饵（羁绊+15 · 赠麝香肝饵×2）",
              "affinityGain": 15,
              "rewardGold": 0,
              "rewardBaitId": "bait_musk_liver",
              "rewardBaitQty": 2,
              "reply": "炉炭文火烘得恰到好处，得两份浓香四溢的山海麝香肝饵。"
            }
          ]
        },
        {
          "charId": "river_fisher",
          "title": "青松篝火 · 江畔渔翁夜烤江鲜",
          "narrative": "村口古渡飘来芦柴清烟，江畔渔翁架起竹签炙烤刚出水的白条鱼，笑眯眯捻须道：“山中跑了一日，来老朽火堆旁尝口鲜，听听大河潮信。”",
          "options": [
            {
              "id": "bf_fisher_1",
              "btnText": "与老翁对坐观星纵论山海垂纶之道（羁绊+20 · 赠碧鳞钓饵×2）",
              "affinityGain": 20,
              "rewardGold": 0,
              "rewardBaitId": "bait_jade_gall",
              "rewardBaitQty": 2,
              "reply": "渔翁抚须畅怀，亲手揉制两份上乘碧鳞灵胆钓饵交予你封篓！"
            },
            {
              "id": "bf_fisher_2",
              "btnText": "帮老翁修补竹编鱼篓与麻线（羁绊+18 · 赠护身符碎片×1）",
              "affinityGain": 18,
              "rewardGold": 0,
              "rewardCharmFrag": 1,
              "reply": "渔翁从江底捞起的古匣中取出一枚温润护身符碎片相赠！"
            },
            {
              "id": "bf_fisher_3",
              "btnText": "以山林野果交换古渡渔获碎银（羁绊+15 · 赠猎金+28）",
              "affinityGain": 15,
              "rewardGold": 28,
              "rewardCharmFrag": 0,
              "reply": "山珍江鲜两相宜，渔翁笑呵呵将二十八猎金递入你手中。"
            }
          ]
        }
      ]
    }
  },
  "tower": {
    "schemaVersion": "1.1.0",
    "towerId": "buzhou_tower_10",
    "towerName": "通天塔·不周试炼",
    "unlockRequirement": "act1_stage3",
    "dailyLimit": 3,
    "startingArmorPierceArrows": 12,
    "infiniteBaseArrowsLabel": "无限",
    "quiverRules": {
      "mainlineLeather": {
        "id": "leather_quiver",
        "name": "兽皮箭袋",
        "normalDropRate": 0.22,
        "eliteDropRate": 0.6,
        "weakspotKillBonus": 0.15,
        "lowAmmoThreshold": 6,
        "lowAmmoDropRate": 0.45,
        "groundLifetimeSec": 6.0,
        "autoMagnetDelaySec": 1.2,
        "ironArrowsGain": 5,
        "armorPierceGain": 2
      },
      "towerSpirit": {
        "id": "spirit_quiver",
        "name": "玄灵箭袋",
        "minionDropRate": 0.3,
        "gauntletGuardDropRate": 0.75,
        "tentacleDropRate": 0.45,
        "cloneDropRate": 1.0,
        "groundLifetimeSec": 7.5,
        "autoMagnetDelaySec": 1.2,
        "armorPierceGain": 6,
        "tripleVolleyDurationSec": 5.0,
        "tripleVolleySplitCount": 2,
        "tripleVolleySplitRatio": 0.35
      }
    },
    "pityRules": {
      "towerBossPityThreshold": 3.0,
      "normalClearPityGain": 1.0,
      "doubleAppraisalPityGain": 0.5,
      "floor10DoubleAppraisalLegendaryRate": 0.35,
      "floor10FirstClearGuaranteedUnowned": true
    },
    "rewardedPlacements": {
      "tower_wave_resupply": {
        "id": "tower_wave_resupply",
        "code": "P1",
        "title": "神坛紧急整备",
        "triggerFloors": [
          5,
          10
        ],
        "triggerWaveAfter": 4,
        "hpRatioThreshold": 0.75,
        "armorPierceThreshold": 12,
        "bannerDurationSec": 8.0,
        "perRunLimit": 1,
        "dailyLimit": 6,
        "armorPierceGain": 18,
        "buffName": "金乌贯弓",
        "buffDurationSec": 12.0,
        "critDmgBonus": 0.35,
        "immuneChillCharges": 1
      },
      "tower_last_stand_revive": {
        "id": "tower_last_stand_revive",
        "code": "P2",
        "title": "塔内聚魂续战",
        "perRunLimit": 1,
        "dailyLimit": 6,
        "reviveHpRatio": 0.6,
        "invulnDurationSec": 2.0,
        "armorPierceGain": 10
      },
      "tower_double_appraisal": {
        "id": "tower_double_appraisal",
        "code": "P3",
        "title": "太虚双倍鉴定匣",
        "minFloor": 6,
        "perRunLimit": 1,
        "dailyLimit": 2,
        "floor10LegendaryRate": 0.35,
        "minRareAffixes": 4,
        "pityBonus": 0.5
      },
      "tower_early_slip_refund": {
        "id": "tower_early_slip_refund",
        "code": "P4",
        "title": "早夭折戟护符",
        "maxFloor": 3,
        "perRunLimit": 1,
        "dailyLimit": 1
      }
    },
    "floors": [
      {
        "floor": 1,
        "name": "第一层·青丘石阶",
        "theme": "forest_mist",
        "bgmKey": "tower_climb",
        "targetKills": 5,
        "hpScale": 1.0,
        "essenceReward": 3,
        "goldReward": 35,
        "spawnIds": [
          "wild_hare",
          "spotted_deer",
          "fierce_boar"
        ]
      },
      {
        "floor": 2,
        "name": "第二层·青岚竹障",
        "theme": "forest_mist",
        "bgmKey": "tower_climb",
        "targetKills": 6,
        "hpScale": 1.12,
        "essenceReward": 4,
        "goldReward": 45,
        "spawnIds": [
          "spotted_deer",
          "fierce_boar",
          "emerald_mingshe"
        ]
      },
      {
        "floor": 3,
        "name": "第三层·赤狸密道",
        "theme": "forest_mist",
        "bgmKey": "tower_climb",
        "targetKills": 6,
        "hpScale": 1.24,
        "essenceReward": 5,
        "goldReward": 55,
        "spawnIds": [
          "fierce_boar",
          "emerald_mingshe",
          "treasure_red_fox"
        ]
      },
      {
        "floor": 4,
        "name": "第四层·昆仑雪廊",
        "theme": "snow_peak",
        "bgmKey": "tower_climb",
        "targetKills": 7,
        "hpScale": 1.38,
        "essenceReward": 6,
        "goldReward": 70,
        "spawnIds": [
          "snow_hare",
          "cliff_bharal",
          "crimson_bifang"
        ]
      },
      {
        "floor": 5,
        "name": "第五层·冰脊神坛驿站",
        "theme": "snow_peak",
        "bgmKey": "tower_climb",
        "hasSupplyAltar": true,
        "targetKills": 7,
        "hpScale": 1.52,
        "essenceReward": 8,
        "goldReward": 90,
        "spawnIds": [
          "snow_hare",
          "crimson_bifang",
          "obsidian_stone_elite"
        ]
      },
      {
        "floor": 6,
        "name": "第六层·幽冥石窟",
        "theme": "shennong_gorge",
        "bgmKey": "tower_climb",
        "targetKills": 8,
        "hpScale": 1.66,
        "essenceReward": 10,
        "goldReward": 110,
        "spawnIds": [
          "nuomask_shansao",
          "lantern_muke",
          "crimson_bifang"
        ]
      },
      {
        "floor": 7,
        "name": "第七层·焦土祭坛",
        "theme": "shennong_gorge",
        "bgmKey": "tower_climb",
        "targetKills": 8,
        "hpScale": 1.8,
        "essenceReward": 12,
        "goldReward": 130,
        "spawnIds": [
          "nuomask_shansao",
          "lantern_muke_elite",
          "obsidian_stone_elite"
        ]
      },
      {
        "floor": 8,
        "name": "第八层·不周残垣",
        "theme": "tower_throne",
        "bgmKey": "tower_climb",
        "targetKills": 9,
        "hpScale": 1.95,
        "essenceReward": 14,
        "goldReward": 155,
        "spawnIds": [
          "crimson_bifang",
          "lantern_muke_elite",
          "obsidian_stone_elite"
        ]
      },
      {
        "floor": 9,
        "name": "第九层·王座前庭",
        "theme": "tower_throne",
        "bgmKey": "tower_climb",
        "targetKills": 10,
        "hpScale": 2.12,
        "essenceReward": 18,
        "goldReward": 185,
        "spawnIds": [
          "lantern_muke_elite",
          "obsidian_stone_elite",
          "treasure_red_fox"
        ]
      },
      {
        "floor": 10,
        "name": "第十层·不周绝顶·万妖王座",
        "theme": "tower_throne",
        "bgmKey": "tower_gauntlet",
        "phase2BgmKey": "tower_baal",
        "isBaalThrone": true,
        "essenceReward": 36,
        "goldReward": 380,
        "phase1": {
          "name": "万妖王座·五凶车轮战",
          "waveIntermissionSec": 2.5,
          "phaseClearHealRatio": 0.25,
          "chaosArray": {
            "name": "混沌迟缓阵",
            "nodeHp": 45,
            "cooldownSec": 12.0,
            "slowRatio": 0.28
          },
          "waves": [
            {
              "wave": 1,
              "bossId": "tower_wave1_bear",
              "artKey": "tower_wave1_bear",
              "name": "狂化·玄铁黑熊王",
              "hp": 420,
              "armor": 10,
              "shieldHp": 0,
              "aiPattern": "bear_zigzag_charge",
              "guards": [
                "fierce_boar",
                "fierce_boar"
              ]
            },
            {
              "wave": 2,
              "bossId": "tower_wave2_diao",
              "artKey": "tower_wave2_diao",
              "name": "青丘·蚀骨蛊雕",
              "hp": 480,
              "armor": 12,
              "shieldHp": 0,
              "aiPattern": "eagle_wind_dive",
              "guards": [
                "emerald_mingshe",
                "crimson_bifang"
              ]
            },
            {
              "wave": 3,
              "bossId": "tower_wave3_tiger",
              "artKey": "tower_wave3_tiger",
              "name": "昆仑·雷纹白虎",
              "hp": 540,
              "armor": 14,
              "shieldHp": 0,
              "aiPattern": "bear_zigzag_charge",
              "guards": [
                "snow_hare",
                "obsidian_stone_elite"
              ]
            },
            {
              "wave": 4,
              "bossId": "tower_wave4_huodou",
              "artKey": "tower_wave4_huodou",
              "name": "赤炎·祸斗兽王",
              "hp": 610,
              "armor": 16,
              "shieldHp": 180,
              "aiPattern": "yeti_evade_boulder",
              "guards": [
                "crimson_bifang",
                "lantern_muke_elite"
              ]
            },
            {
              "wave": 5,
              "bossId": "tower_wave5_xingtian",
              "artKey": "tower_wave5_xingtian",
              "name": "刑天残魂·战狂",
              "hp": 720,
              "armor": 18,
              "shieldHp": 0,
              "aiPattern": "yeti_evade_boulder",
              "guards": [
                "obsidian_stone_elite",
                "lantern_muke_elite"
              ]
            }
          ]
        },
        "phase2": {
          "name": "太虚裂隙·真假魔神决战",
          "trueBoss": {
            "id": "tower_taotie_true",
            "artKey": "boss_taotie",
            "name": "吞天饕餮·太虚真身",
            "hp": 2680,
            "armor": 20,
            "bodyRadius": 62,
            "weakspotRadius": 20
          },
          "clone": {
            "id": "tower_taotie_clone",
            "artKey": "boss_taotie",
            "name": "吞天饕餮·太虚幻身",
            "hpRatio": 0.24,
            "minHp": 480,
            "alpha": 0.88,
            "outlineColor": "#9B6BFF",
            "damageTakenMult": 2.2,
            "maxActive": 1,
            "canSummonClone": false,
            "triggerHpRatios": [
              0.75,
              0.4
            ],
            "cooldownSec": 22.0,
            "shatterHealRatio": 0.15,
            "shatterBacklashStaggerSec": 2.5,
            "guaranteedSpiritQuiverDrop": 1
          },
          "iceNova": {
            "name": "玄冰寒潮",
            "coreHp": 50,
            "cooldownSec": 13.5,
            "drawSlowRatio": 0.3,
            "slowDurationSec": 4.5
          },
          "tentacles": {
            "name": "幽冥触须",
            "count": 3,
            "hp": 35,
            "cooldownSec": 11.0,
            "spiritQuiverDropRate": 0.45
          }
        }
      }
    ]
  },
  "quests": {
    "schemaVersion": "2.0.0",
    "zeroUgcCompliant": true,
    "motifTitle": "苍梧子之谜 · 五幕宿命长卷",
    "acts": [
      {
        "actId": "act1",
        "order": 1,
        "title": "第一幕·迷雾深林",
        "realm": "normal",
        "realmLabel": "凡尘境",
        "levelRange": [
          1,
          7
        ],
        "region": "迷雾深林",
        "summary": "黑煞重锁青松林，断弦残铁再现师尊昔年暗记。"
      },
      {
        "actId": "act2",
        "order": 2,
        "title": "第二幕·绝顶雪山",
        "realm": "normal",
        "realmLabel": "凡尘境",
        "levelRange": [
          8,
          14
        ],
        "region": "绝顶雪山",
        "summary": "寒江冰封灵珠隐，风口金雕衔来天枢残印。"
      },
      {
        "actId": "act3",
        "order": 3,
        "title": "第三幕·神农幽谷",
        "realm": "normal",
        "realmLabel": "凡尘境",
        "levelRange": [
          15,
          20
        ],
        "region": "神农幽谷",
        "summary": "丹炉试火辟妖氛，断崖箭刻道破十年孤忠。"
      },
      {
        "actId": "act4",
        "order": 4,
        "title": "第四幕·神农深渊",
        "realm": "nightmare",
        "realmLabel": "凶兽境",
        "levelRange": [
          21,
          40
        ],
        "region": "神农深渊",
        "summary": "黑煞压境抗性骤寒，奉师命射碎饕餮心牢。"
      },
      {
        "actId": "act5",
        "order": 5,
        "title": "第五幕·不周天柱",
        "realm": "hell",
        "realmLabel": "荒神境",
        "levelRange": [
          41,
          60
        ],
        "region": "不周天柱",
        "summary": "玄火破妄登十层绝顶，斩双生魔影重定山海。"
      }
    ],
    "quests": [
      {
        "id": "act1_q1",
        "actId": "act1",
        "order": 1,
        "title": "断弦残铁",
        "requiredLevel": 1,
        "npcId": "tieshou_laohu",
        "npcName": "铁手老胡",
        "objectiveText": "迷雾深林狩猎 1 次",
        "targetType": "hunt_act",
        "targetKey": "forest_mist",
        "targetCount": 1,
        "rewardSummary": "解锁后山挖矿与百炼锻造，精铁羽箭 +30",
        "rewards": {
          "unlocks": [
            "mining",
            "forging"
          ],
          "arrows": 30
        },
        "introLines": [
          "十年未见苍梧子，昨夜黑影掠林，唯余这半截染煞断箭。",
          "箭尾三道回纹乃你师门独记，老夫追入深林，百炼重锤竟震落涧底。",
          "入迷雾深林寻回重锤与寒铁，重开炉火，方知你师尊是生是死。"
        ],
        "choices": [
          {
            "id": "calm",
            "tag": "沉毅",
            "text": "既是师门箭迹，晚辈自当入林查明。",
            "reply": "沉稳利落，倒有几分苍梧子当年的风骨。带上羽箭去吧。"
          },
          {
            "id": "care",
            "tag": "关切",
            "text": "胡叔可曾伤着筋骨？重锤包在我身上。",
            "reply": "一把老骨头还撑得住，只怕林中黑煞比十年前更凶了。"
          }
        ],
        "outroLines": [
          "好筋骨！这锤上煞痕非人力可留，苍梧子怕是背着天大的凶险。",
          "后山矿脉与百炼炉今日起为你重燃，好铁配好弓，莫堕了师门威名。"
        ],
        "dialogue": {
          "lines": [
            "十年未见苍梧子，昨夜黑影掠林，唯余这半截染煞断箭。",
            "箭尾三道回纹乃你师门独记，老夫追入深林，百炼重锤竟震落涧底。",
            "入迷雾深林寻回重锤与寒铁，重开炉火，方知你师尊是生是死。"
          ],
          "choices": [
            {
              "id": "calm",
              "tag": "沉毅",
              "text": "既是师门箭迹，晚辈自当入林查明。",
              "reply": "沉稳利落，倒有几分苍梧子当年的风骨。带上羽箭去吧。"
            },
            {
              "id": "care",
              "tag": "关切",
              "text": "胡叔可曾伤着筋骨？重锤包在我身上。",
              "reply": "一把老骨头还撑得住，只怕林中黑煞比十年前更凶了。"
            }
          ],
          "outroLines": [
            "好筋骨！这锤上煞痕非人力可留，苍梧子怕是背着天大的凶险。",
            "后山矿脉与百炼炉今日起为你重燃，好铁配好弓，莫堕了师门威名。"
          ]
        }
      },
      {
        "id": "act1_q2",
        "actId": "act1",
        "order": 2,
        "title": "瘴泉清源",
        "requiredLevel": 4,
        "npcId": "bai_zhi",
        "npcName": "医女白芷",
        "objectiveText": "讨伐迷雾凶兽 3 只",
        "targetType": "hunt_kills",
        "targetKey": "forest_mist",
        "targetCount": 3,
        "rewardSummary": "解锁山林药圃与免费洗髓特权，洗髓易筋丹 +1",
        "rewards": {
          "unlocks": [
            "herbarium_garden",
            "free_respec"
          ],
          "freeRespecCount": 1,
          "materials": {
            "item_xisui_pill": 1
          }
        },
        "introLines": [
          "村后灵泉昨夜泛起黑沫，饮水山鹿尽皆狂躁，眼泛妖红。",
          "我在泉眼拾得一片焦枯药叶，正是苍梧前辈昔年常佩的清心草。",
          "请入林讨伐三只染煞凶兽，取回净水灵苔，助我涤净泉源。"
        ],
        "choices": [
          {
            "id": "prudent",
            "tag": "审慎",
            "text": "师尊既携清心草过境，必有隐情。",
            "reply": "我也信前辈绝非投煞之人，待泉水澄清，或能窥见端倪。"
          },
          {
            "id": "kind",
            "tag": "仁心",
            "text": "村民饮水要紧，我这便去清剿瘴兽。",
            "reply": "多谢援手。林中瘴毒蚀骨，切莫被狂兽近身。"
          }
        ],
        "outroLines": [
          "灵苔入泉，浊瘴尽散。药叶背面竟有前辈指尖掐出的求援暗记。",
          "山林药圃已开，这枚洗髓易筋丹可随时为你重塑筋骨、调转潜能。"
        ],
        "dialogue": {
          "lines": [
            "村后灵泉昨夜泛起黑沫，饮水山鹿尽皆狂躁，眼泛妖红。",
            "我在泉眼拾得一片焦枯药叶，正是苍梧前辈昔年常佩的清心草。",
            "请入林讨伐三只染煞凶兽，取回净水灵苔，助我涤净泉源。"
          ],
          "choices": [
            {
              "id": "prudent",
              "tag": "审慎",
              "text": "师尊既携清心草过境，必有隐情。",
              "reply": "我也信前辈绝非投煞之人，待泉水澄清，或能窥见端倪。"
            },
            {
              "id": "kind",
              "tag": "仁心",
              "text": "村民饮水要紧，我这便去清剿瘴兽。",
              "reply": "多谢援手。林中瘴毒蚀骨，切莫被狂兽近身。"
            }
          ],
          "outroLines": [
            "灵苔入泉，浊瘴尽散。药叶背面竟有前辈指尖掐出的求援暗记。",
            "山林药圃已开，这枚洗髓易筋丹可随时为你重塑筋骨、调转潜能。"
          ]
        }
      },
      {
        "id": "act1_q3",
        "actId": "act1",
        "order": 3,
        "title": "玄熊镇印",
        "requiredLevel": 7,
        "npcId": "su_yueniang",
        "npcName": "苏月娘",
        "objectiveText": "击败首领【玄铁黑熊王】",
        "targetType": "defeat_boss",
        "targetKey": "iron_bear_king",
        "targetCount": 1,
        "rewardSummary": "《苍梧残卷·上》（永久潜能 +5），珍品宝弓",
        "rewards": {
          "permanentAttrPoints": 5,
          "guaranteedRare": true
        },
        "introLines": [
          "孩子，深林尽头的古祭坛塌了，玄铁黑熊王正疯狂撞击石门。",
          "昨夜风雪里，我分明听见苍梧大哥在林外剧咳，却一步未入青松村。",
          "去降伏黑熊王吧，它脊背嵌着你师门的旧匣，里头定藏着答案。"
        ],
        "choices": [
          {
            "id": "firm",
            "tag": "决然",
            "text": "十年音讯全无，这一匣秘密我势在必得。",
            "reply": "黑熊王周身坚逾寒铁，唯有凝神瞄准眼窝方能一箭破防。"
          },
          {
            "id": "warm",
            "tag": "温言",
            "text": "月娘莫忧，我定查明师尊过门不入之谜。",
            "reply": "好孩子，客栈灯火给你留着，千万平安归来。"
          }
        ],
        "outroLines": [
          "旧匣里竟是半部《苍梧残卷》，字字皆是他为你推演的破煞弓道！",
          "他背负黑煞不敢近村，是在引你往绝顶雪山追寻他的足迹。"
        ],
        "dialogue": {
          "lines": [
            "孩子，深林尽头的古祭坛塌了，玄铁黑熊王正疯狂撞击石门。",
            "昨夜风雪里，我分明听见苍梧大哥在林外剧咳，却一步未入青松村。",
            "去降伏黑熊王吧，它脊背嵌着你师门的旧匣，里头定藏着答案。"
          ],
          "choices": [
            {
              "id": "firm",
              "tag": "决然",
              "text": "十年音讯全无，这一匣秘密我势在必得。",
              "reply": "黑熊王周身坚逾寒铁，唯有凝神瞄准眼窝方能一箭破防。"
            },
            {
              "id": "warm",
              "tag": "温言",
              "text": "月娘莫忧，我定查明师尊过门不入之谜。",
              "reply": "好孩子，客栈灯火给你留着，千万平安归来。"
            }
          ],
          "outroLines": [
            "旧匣里竟是半部《苍梧残卷》，字字皆是他为你推演的破煞弓道！",
            "他背负黑煞不敢近村，是在引你往绝顶雪山追寻他的足迹。"
          ]
        }
      },
      {
        "id": "act2_q1",
        "actId": "act2",
        "order": 4,
        "title": "冰江灵韵",
        "requiredLevel": 8,
        "npcId": "river_fisher",
        "npcName": "江畔渔翁",
        "objectiveText": "雪巅寒江狩猎 1 次",
        "targetType": "hunt_act",
        "targetKey": "snow_peak",
        "targetCount": 1,
        "rewardSummary": "解锁古渡垂钓与护身符专袋，水脉灵珠 +1",
        "rewards": {
          "unlocks": [
            "fishing",
            "charm_bag"
          ],
          "charm": {
            "charmId": "quest_water_jade_pearl",
            "charmType": "small_charm",
            "name": "水脉灵珠",
            "rarity": "rare",
            "allResist": 8,
            "mf": 4,
            "atk": 2
          }
        },
        "introLines": [
          "小友止步，上雪山的路已被寒潮封住，连寒江老蚌都浮上了冰面。",
          "数日前一道孤影踏冰北去，随手抛下一枚定水珠，才保住古渡未崩。",
          "替老朽去寒江浅滩驱散扰水冰兽，我教你钓取水底灵珠护身。"
        ],
        "choices": [
          {
            "id": "trace",
            "tag": "追索",
            "text": "踏冰北去之人，可曾背负断弦古弓？",
            "reply": "风雪迷眼只见残弓轮廓，但他步履蹒跚，似在与体内凶物角力。"
          },
          {
            "id": "humble",
            "tag": "虚心",
            "text": "愿助前辈靖平寒江，还请指点垂钓之道。",
            "reply": "哈哈，一竿一弦皆重张弛，你控得住弓弦，便溜得起巨鳞。"
          }
        ],
        "outroLines": [
          "寒潮稍退，收好这只乾坤灵珠袋，水脉蚌珠置于袋中便可时刻温养。",
          "古渡钓台随时为你留竿，若遇劲敌久攻不下，不妨来江边寻些造化。"
        ],
        "dialogue": {
          "lines": [
            "小友止步，上雪山的路已被寒潮封住，连寒江老蚌都浮上了冰面。",
            "数日前一道孤影踏冰北去，随手抛下一枚定水珠，才保住古渡未崩。",
            "替老朽去寒江浅滩驱散扰水冰兽，我教你钓取水底灵珠护身。"
          ],
          "choices": [
            {
              "id": "trace",
              "tag": "追索",
              "text": "踏冰北去之人，可曾背负断弦古弓？",
              "reply": "风雪迷眼只见残弓轮廓，但他步履蹒跚，似在与体内凶物角力。"
            },
            {
              "id": "humble",
              "tag": "虚心",
              "text": "愿助前辈靖平寒江，还请指点垂钓之道。",
              "reply": "哈哈，一竿一弦皆重张弛，你控得住弓弦，便溜得起巨鳞。"
            }
          ],
          "outroLines": [
            "寒潮稍退，收好这只乾坤灵珠袋，水脉蚌珠置于袋中便可时刻温养。",
            "古渡钓台随时为你留竿，若遇劲敌久攻不下，不妨来江边寻些造化。"
          ]
        }
      },
      {
        "id": "act2_q2",
        "actId": "act2",
        "order": 5,
        "title": "庖丁寻珍",
        "requiredLevel": 11,
        "npcId": "zheng_paoding",
        "npcName": "郑庖丁",
        "objectiveText": "讨伐雪巅寒兽 3 只",
        "targetType": "hunt_kills",
        "targetKey": "snow_peak",
        "targetCount": 3,
        "rewardSummary": "解锁庖丁解兽与御膳烹饪，暖身抗寒羹 +2",
        "rewards": {
          "unlocks": [
            "cooking"
          ],
          "unlockRecipe": "dish_warm_cold_soup",
          "materials": {
            "dish_warm_cold_soup": 2
          }
        },
        "introLines": [
          "小友来得正好！绝顶风口寒毒刺骨，寻常猎手未开弓手指便已冻僵。",
          "当年苍梧子登峰前，必来我案前吃一碗滚烫的雪兽护脉羹。",
          "去雪岭猎三头肥壮寒兽回来试刀开灶，郑某给你露一手御膳绝活！"
        ],
        "choices": [
          {
            "id": "bold",
            "tag": "豪快",
            "text": "久闻庖丁刀法入神，我这便去猎兽备料。",
            "reply": "痛快！认准筋骨缝隙下箭，莫把上好兽脊射烂喽！"
          },
          {
            "id": "ask",
            "tag": "问询",
            "text": "师尊近日过雪山时，可曾来取过御膳？",
            "reply": "唉，灶台冷灰上只留了一块寒铁令牌，他怕身上的煞气污了汤锅。"
          }
        ],
        "outroLines": [
          "刀走神理，骨肉自解！喝下这碗热羹，风雪煞寒便伤不得你分毫。",
          "往后猎得奇珍异兽尽管送来御膳房，越往深渊走，越靠食补撑命！"
        ],
        "dialogue": {
          "lines": [
            "小友来得正好！绝顶风口寒毒刺骨，寻常猎手未开弓手指便已冻僵。",
            "当年苍梧子登峰前，必来我案前吃一碗滚烫的雪兽护脉羹。",
            "去雪岭猎三头肥壮寒兽回来试刀开灶，郑某给你露一手御膳绝活！"
          ],
          "choices": [
            {
              "id": "bold",
              "tag": "豪快",
              "text": "久闻庖丁刀法入神，我这便去猎兽备料。",
              "reply": "痛快！认准筋骨缝隙下箭，莫把上好兽脊射烂喽！"
            },
            {
              "id": "ask",
              "tag": "问询",
              "text": "师尊近日过雪山时，可曾来取过御膳？",
              "reply": "唉，灶台冷灰上只留了一块寒铁令牌，他怕身上的煞气污了汤锅。"
            }
          ],
          "outroLines": [
            "刀走神理，骨肉自解！喝下这碗热羹，风雪煞寒便伤不得你分毫。",
            "往后猎得奇珍异兽尽管送来御膳房，越往深渊走，越靠食补撑命！"
          ]
        }
      },
      {
        "id": "act2_q3",
        "actId": "act2",
        "order": 6,
        "title": "金雕霜心",
        "requiredLevel": 14,
        "npcId": "xiao_hanyi",
        "npcName": "萧寒衣",
        "objectiveText": "击败首领【苍穹金雕王】",
        "targetType": "defeat_boss",
        "targetKey": "sky_eagle_king",
        "targetCount": 1,
        "rewardSummary": "霜封兽心灵膳（永久最大气血 +20），暗金古宝",
        "rewards": {
          "permanentHp": 20,
          "guaranteedLegendary": true,
          "guaranteedLegendaryId": "leg_kunlun_frost_xbow"
        },
        "introLines": [
          "风口那头苍穹金雕王吞下天枢残印，双翼一振便封死绝顶朔风。",
          "我曾见黑雾孤影引弓而不发，似是刻意留此凶禽，磨砺后来人。",
          "射落金雕，取其外覆玄霜、内蕴炎阳的兽心，回营寻郑庖丁入馔。"
        ],
        "choices": [
          {
            "id": "proud",
            "tag": "孤傲",
            "text": "师尊留下的试炼，我一箭接下便是。",
            "reply": "好胆魄。金雕俯冲之际双目微张，只给你半息出箭之机。"
          },
          {
            "id": "respect",
            "tag": "敬重",
            "text": "多谢萧兄指路，射落雕王后再讨教剑意。",
            "reply": "剑与弓殊途同归，活着从风口走下来，我的剑自会为你引路。"
          }
        ],
        "outroLines": [
          "金雕既陨，郑庖丁已将霜封兽心化作固本灵膳，你气血已脱胎换骨。",
          "雕爪残印指向神农幽谷，那道孤影体内的凶兽，快要压不住了。"
        ],
        "dialogue": {
          "lines": [
            "风口那头苍穹金雕王吞下天枢残印，双翼一振便封死绝顶朔风。",
            "我曾见黑雾孤影引弓而不发，似是刻意留此凶禽，磨砺后来人。",
            "射落金雕，取其外覆玄霜、内蕴炎阳的兽心，回营寻郑庖丁入馔。"
          ],
          "choices": [
            {
              "id": "proud",
              "tag": "孤傲",
              "text": "师尊留下的试炼，我一箭接下便是。",
              "reply": "好胆魄。金雕俯冲之际双目微张，只给你半息出箭之机。"
            },
            {
              "id": "respect",
              "tag": "敬重",
              "text": "多谢萧兄指路，射落雕王后再讨教剑意。",
              "reply": "剑与弓殊途同归，活着从风口走下来，我的剑自会为你引路。"
            }
          ],
          "outroLines": [
            "金雕既陨，郑庖丁已将霜封兽心化作固本灵膳，你气血已脱胎换骨。",
            "雕爪残印指向神农幽谷，那道孤影体内的凶兽，快要压不住了。"
          ]
        }
      },
      {
        "id": "act3_q1",
        "actId": "act3",
        "order": 7,
        "title": "茶药同源",
        "requiredLevel": 15,
        "npcId": "shen_qingming",
        "coNpcId": "bai_zhi",
        "npcName": "沈清茗",
        "objectiveText": "神农幽谷狩猎 1 次",
        "targetType": "hunt_act",
        "targetKey": "shennong_gorge",
        "targetCount": 1,
        "rewardSummary": "解锁丹炉炼金与元素涂矢，赤焰涂矢膏 +2",
        "rewards": {
          "unlocks": [
            "alchemy"
          ],
          "materials": {
            "coat_crimson_flame": 2
          }
        },
        "introLines": [
          "神农幽谷湿瘴弥漫，连茶馆炉中珍藏的地肺灵火都暗了三分。",
          "白芷欲开丹炉炼制涂矢灵膏，却苦无幽谷深处的阳炎火种引燃药性。",
          "小友入谷探路时，不妨替我与白芷取回火种，以茶汤调和百草烈性。"
        ],
        "choices": [
          {
            "id": "insight",
            "tag": "悟道",
            "text": "以茶入丹、附火于矢，确是破瘴妙法。",
            "reply": "文火煎茶养神识，武火凝膏破坚甲，小友一点即透。"
          },
          {
            "id": "promise",
            "tag": "应诺",
            "text": "幽谷火种交给我，定助二位重开丹炉。",
            "reply": "饮尽这盏明前清茗再动身吧，可保你在迷瘴中心神不乱。"
          }
        ],
        "outroLines": [
          "茶引药力，丹炉重明！白芷已将首批赤焰涂矢膏封入瓷瓶。",
          "日后若遇刀箭难伤的石肤荒怪，将冰火灵膏涂于箭簇便可一击洞穿。"
        ],
        "dialogue": {
          "lines": [
            "神农幽谷湿瘴弥漫，连茶馆炉中珍藏的地肺灵火都暗了三分。",
            "白芷欲开丹炉炼制涂矢灵膏，却苦无幽谷深处的阳炎火种引燃药性。",
            "小友入谷探路时，不妨替我与白芷取回火种，以茶汤调和百草烈性。"
          ],
          "choices": [
            {
              "id": "insight",
              "tag": "悟道",
              "text": "以茶入丹、附火于矢，确是破瘴妙法。",
              "reply": "文火煎茶养神识，武火凝膏破坚甲，小友一点即透。"
            },
            {
              "id": "promise",
              "tag": "应诺",
              "text": "幽谷火种交给我，定助二位重开丹炉。",
              "reply": "饮尽这盏明前清茗再动身吧，可保你在迷瘴中心神不乱。"
            }
          ],
          "outroLines": [
            "茶引药力，丹炉重明！白芷已将首批赤焰涂矢膏封入瓷瓶。",
            "日后若遇刀箭难伤的石肤荒怪，将冰火灵膏涂于箭簇便可一击洞穿。"
          ]
        }
      },
      {
        "id": "act3_q2",
        "actId": "act3",
        "order": 8,
        "title": "百草辟邪",
        "requiredLevel": 18,
        "npcId": "lu_qingzhou",
        "coNpcId": "bai_zhi",
        "npcName": "陆轻舟",
        "objectiveText": "讨伐神农精怪 4 只",
        "targetType": "hunt_kills",
        "targetKey": "shennong_gorge",
        "targetCount": 4,
        "rewardSummary": "百草辟邪囊（永久全煞气与寒毒抗性 +10%）",
        "rewards": {
          "permanentResist": 10
        },
        "introLines": [
          "朋友留神！我刚从幽谷押货逃回来，四只狂化精怪劫走了压箱宝囊。",
          "那只百草辟邪囊还是十年前苍梧前辈托我保管，指名留给传人的！",
          "帮陆某讨伐那四只精怪夺回行囊，辟邪宝囊归你，其余散货归我！"
        ],
        "choices": [
          {
            "id": "urgent",
            "tag": "急切",
            "text": "师尊十年前便备下此物？速带我追回！",
            "reply": "前辈早算到幽谷深处煞毒蚀魂，没有此囊护体，谁也进不了深渊！"
          },
          {
            "id": "frank",
            "tag": "爽朗",
            "text": "一言为定，陆兄且看我四箭定乾坤。",
            "reply": "哈哈，跟痛快人做买卖就是舒坦，我在谷口替你掠阵！"
          }
        ],
        "outroLines": [
          "物归原主！佩戴这只百草辟邪囊，周身寒毒与黑煞立减一成。",
          "囊底还压着半块指向断崖的旧木牌，前辈似乎正在崖前苦苦支撑。"
        ],
        "dialogue": {
          "lines": [
            "朋友留神！我刚从幽谷押货逃回来，四只狂化精怪劫走了压箱宝囊。",
            "那只百草辟邪囊还是十年前苍梧前辈托我保管，指名留给传人的！",
            "帮陆某讨伐那四只精怪夺回行囊，辟邪宝囊归你，其余散货归我！"
          ],
          "choices": [
            {
              "id": "urgent",
              "tag": "急切",
              "text": "师尊十年前便备下此物？速带我追回！",
              "reply": "前辈早算到幽谷深处煞毒蚀魂，没有此囊护体，谁也进不了深渊！"
            },
            {
              "id": "frank",
              "tag": "爽朗",
              "text": "一言为定，陆兄且看我四箭定乾坤。",
              "reply": "哈哈，跟痛快人做买卖就是舒坦，我在谷口替你掠阵！"
            }
          ],
          "outroLines": [
            "物归原主！佩戴这只百草辟邪囊，周身寒毒与黑煞立减一成。",
            "囊底还压着半块指向断崖的旧木牌，前辈似乎正在崖前苦苦支撑。"
          ]
        }
      },
      {
        "id": "act3_q3",
        "actId": "act3",
        "order": 9,
        "title": "石壁绝笔",
        "requiredLevel": 20,
        "npcId": "su_yueniang",
        "npcName": "苏月娘",
        "objectiveText": "击败首领【赤焰雪怪王】",
        "targetType": "defeat_boss",
        "targetKey": "flame_yeti_king",
        "targetCount": 1,
        "rewardSummary": "突破 20 重境界上限，解锁凶兽境（21-40 重）",
        "rewards": {
          "unlockRealm": "nightmare",
          "advanceStoryStage": "stage2_truth"
        },
        "introLines": [
          "探路行商仓皇回报，神农断崖前有一头赤焰雪怪王昼夜盘踞。",
          "更蹊跷的是，崖壁似有箭簇新刻的字迹，偏被漫天妖氛死死遮蔽。",
          "去降伏那头雪怪王，看清崖上留字，十年前的旧账该揭开谜底了。"
        ],
        "choices": [
          {
            "id": "resolve",
            "tag": "执念",
            "text": "无论崖上刻的是恩是怨，我必亲眼看清。",
            "reply": "赤焰雪怪王狂暴异常，备足寒霜涂矢膏，莫在黎明前倒下。"
          },
          {
            "id": "trust",
            "tag": "笃信",
            "text": "月娘放心，降伏雪怪后我便拓字归来。",
            "reply": "去吧孩子，我有预感，苍梧大哥十年的委屈今日终要大白。"
          }
        ],
        "outroLines": [
          "“吾躯已作饕餮牢笼，勿念师恩，来神农深渊射碎吾心。”",
          "十年骂名原是孤身镇凶！深渊凶兽境已开，备齐抗性御膳再去送他。"
        ],
        "dialogue": {
          "lines": [
            "探路行商仓皇回报，神农断崖前有一头赤焰雪怪王昼夜盘踞。",
            "更蹊跷的是，崖壁似有箭簇新刻的字迹，偏被漫天妖氛死死遮蔽。",
            "去降伏那头雪怪王，看清崖上留字，十年前的旧账该揭开谜底了。"
          ],
          "choices": [
            {
              "id": "resolve",
              "tag": "执念",
              "text": "无论崖上刻的是恩是怨，我必亲眼看清。",
              "reply": "赤焰雪怪王狂暴异常，备足寒霜涂矢膏，莫在黎明前倒下。"
            },
            {
              "id": "trust",
              "tag": "笃信",
              "text": "月娘放心，降伏雪怪后我便拓字归来。",
              "reply": "去吧孩子，我有预感，苍梧大哥十年的委屈今日终要大白。"
            }
          ],
          "outroLines": [
            "“吾躯已作饕餮牢笼，勿念师恩，来神农深渊射碎吾心。”",
            "十年骂名原是孤身镇凶！深渊凶兽境已开，备齐抗性御膳再去送他。"
          ]
        }
      },
      {
        "id": "act4_q1",
        "actId": "act4",
        "order": 10,
        "title": "逆煞试锋",
        "requiredLevel": 24,
        "npcId": "xiao_hanyi",
        "npcName": "萧寒衣",
        "objectiveText": "凶兽境前哨狩猎 1 次",
        "targetType": "hunt_realm",
        "targetKey": "nightmare",
        "targetCount": 1,
        "rewardSummary": "护身符专袋扩容，太乙紫金丹 +3",
        "rewards": {
          "bagCapBonus": 10,
          "charmStashCapBonus": 10,
          "materials": {
            "item_taixu_elixir": 3
          }
        },
        "introLines": [
          "踏入凶兽境，深渊浊煞便会削去你二成五护体抗性，切莫轻敌。",
          "前哨精怪皆已生出疾风或石肤异变，凡尘境的旧弓已难一箭建功。",
          "先入前哨试锋一局，检验你的御膳与重弓成色，活着回来见我。"
        ],
        "choices": [
          {
            "id": "fierce",
            "tag": "战意",
            "text": "煞气虽重，正好拿深渊凶兽磨我的箭簇！",
            "reply": "锋芒够利，但切记看清精怪词缀，贪弓蓄力必受反噬。"
          },
          {
            "id": "steady",
            "tag": "沉稳",
            "text": "多谢提点，我先服下抗性灵膳再入阵。",
            "reply": "善战者先立于不败，去吧，让我看看苍梧高足的真本领。"
          }
        ],
        "outroLines": [
          "能在深渊浊煞中全身而退，你的根骨与眼力已跨入一流神羿之列。",
          "收好扩充后的灵珠袋与三枚太乙紫金丹，真正的恶战还在深渊腹地。"
        ],
        "dialogue": {
          "lines": [
            "踏入凶兽境，深渊浊煞便会削去你二成五护体抗性，切莫轻敌。",
            "前哨精怪皆已生出疾风或石肤异变，凡尘境的旧弓已难一箭建功。",
            "先入前哨试锋一局，检验你的御膳与重弓成色，活着回来见我。"
          ],
          "choices": [
            {
              "id": "fierce",
              "tag": "战意",
              "text": "煞气虽重，正好拿深渊凶兽磨我的箭簇！",
              "reply": "锋芒够利，但切记看清精怪词缀，贪弓蓄力必受反噬。"
            },
            {
              "id": "steady",
              "tag": "沉稳",
              "text": "多谢提点，我先服下抗性灵膳再入阵。",
              "reply": "善战者先立于不败，去吧，让我看看苍梧高足的真本领。"
            }
          ],
          "outroLines": [
            "能在深渊浊煞中全身而退，你的根骨与眼力已跨入一流神羿之列。",
            "收好扩充后的灵珠袋与三枚太乙紫金丹，真正的恶战还在深渊腹地。"
          ]
        }
      },
      {
        "id": "act4_q2",
        "actId": "act4",
        "order": 11,
        "title": "碎印熔炉",
        "requiredLevel": 32,
        "npcId": "tieshou_laohu",
        "coNpcId": "qingqiu_fox",
        "npcName": "铁手老胡",
        "objectiveText": "夺取并击碎邪化锁魂石 5 枚",
        "targetType": "hunt_realm_kills",
        "targetKey": "nightmare",
        "targetCount": 5,
        "rewardSummary": "不周陨铁 +3，稀有灵珠 +1，《苍梧残卷·下》（潜能 +5）",
        "rewards": {
          "materials": {
            "ore_buzhou_meteor": 3
          },
          "permanentAttrPoints": 5,
          "charm": {
            "charmId": "quest_soul_forge_pearl",
            "charmType": "large_charm",
            "name": "碎印玄火灵珠",
            "rarity": "rare",
            "allResist": 12,
            "mf": 8,
            "armorPen": 5
          }
        },
        "introLines": [
          "饕餮借深渊五座邪化锁魂石汲取地脉，再不砸碎，神仙也救不回你师尊！",
          "寻常刀剑劈不开那妖石，唯有夺回石核，架在我百炼熔炉上用重锤硬砸！",
          "去深渊夺五枚锁魂石回来，老夫拼着虎口崩裂，也替你敲出真金陨铁！"
        ],
        "choices": [
          {
            "id": "iron",
            "tag": "铁血",
            "text": "断饕餮爪牙，五枚妖石我一枚不落取回！",
            "reply": "好胆魄，够血性！老夫这就把炉火催到十成等你凯旋！"
          },
          {
            "id": "ally",
            "tag": "并肩",
            "text": "胡叔备好百炼锤，我们师徒欠你的日后再还。",
            "reply": "说甚两家话！苍梧子是我过命的兄弟，快去快回！"
          }
        ],
        "outroLines": [
          "锤落石碎，紫电冲霄！不周陨铁与极品灵珠全从妖石核里爆出来了！",
          "石底还封着下半部《苍梧残卷》，融会贯通后，去神农祭坛做个了断吧。"
        ],
        "dialogue": {
          "lines": [
            "饕餮借深渊五座邪化锁魂石汲取地脉，再不砸碎，神仙也救不回你师尊！",
            "寻常刀剑劈不开那妖石，唯有夺回石核，架在我百炼熔炉上用重锤硬砸！",
            "去深渊夺五枚锁魂石回来，老夫拼着虎口崩裂，也替你敲出真金陨铁！"
          ],
          "choices": [
            {
              "id": "iron",
              "tag": "铁血",
              "text": "断饕餮爪牙，五枚妖石我一枚不落取回！",
              "reply": "好胆魄，够血性！老夫这就把炉火催到十成等你凯旋！"
            },
            {
              "id": "ally",
              "tag": "并肩",
              "text": "胡叔备好百炼锤，我们师徒欠你的日后再还。",
              "reply": "说甚两家话！苍梧子是我过命的兄弟，快去快回！"
            }
          ],
          "outroLines": [
            "锤落石碎，紫电冲霄！不周陨铁与极品灵珠全从妖石核里爆出来了！",
            "石底还封着下半部《苍梧残卷》，融会贯通后，去神农祭坛做个了断吧。"
          ]
        }
      },
      {
        "id": "act4_q3",
        "actId": "act4",
        "order": 12,
        "title": "吞天伏诛",
        "requiredLevel": 40,
        "npcId": "su_yueniang",
        "npcName": "苏月娘",
        "objectiveText": "击败首领【吞天饕餮】",
        "targetType": "defeat_boss",
        "targetKey": "taotie_world_boss",
        "targetCount": 1,
        "rewardSummary": "必掉暗金古宝，突破 40 重上限，解锁荒神境（41-60 重）",
        "rewards": {
          "guaranteedLegendary": true,
          "guaranteedLegendaryId": "leg_houyi_sun_bow",
          "unlockRealm": "hell",
          "advanceStoryStage": "stage3_endgame"
        },
        "introLines": [
          "神农祭坛黑云压顶，锁魂印碎，吞天饕餮三阶真身已彻底苏醒。",
          "苍梧子撑了整整十年，如今最后一缕神智将泯，唯求死于爱徒箭下。",
          "拉满你的弓吧，莫让手抖——这一箭，是替青松村全他一世清名。"
        ],
        "choices": [
          {
            "id": "solemn",
            "tag": "悲壮",
            "text": "晚辈领命，定不负师尊十年孤守！",
            "reply": "九位同道皆在营中为你燃灯祈愿，去斩断这十年的宿命吧。"
          },
          {
            "id": "remember",
            "tag": "铭心",
            "text": "待饕餮伏诛，我带师尊的断弓回村安葬。",
            "reply": "村口青松下早已备好一坛陈酿，只等你带他魂归故里。"
          }
        ],
        "outroLines": [
          "箭穿凶核那刻，苍梧子残魂含笑化烟，指尖却遥遥指向不周天柱。",
          "饕餮虽灭，窃走天柱残印的幕后黑影已遁入荒神境，大劫尚未终局。"
        ],
        "dialogue": {
          "lines": [
            "神农祭坛黑云压顶，锁魂印碎，吞天饕餮三阶真身已彻底苏醒。",
            "苍梧子撑了整整十年，如今最后一缕神智将泯，唯求死于爱徒箭下。",
            "拉满你的弓吧，莫让手抖——这一箭，是替青松村全他一世清名。"
          ],
          "choices": [
            {
              "id": "solemn",
              "tag": "悲壮",
              "text": "晚辈领命，定不负师尊十年孤守！",
              "reply": "九位同道皆在营中为你燃灯祈愿，去斩断这十年的宿命吧。"
            },
            {
              "id": "remember",
              "tag": "铭心",
              "text": "待饕餮伏诛，我带师尊的断弓回村安葬。",
              "reply": "村口青松下早已备好一坛陈酿，只等你带他魂归故里。"
            }
          ],
          "outroLines": [
            "箭穿凶核那刻，苍梧子残魂含笑化烟，指尖却遥遥指向不周天柱。",
            "饕餮虽灭，窃走天柱残印的幕后黑影已遁入荒神境，大劫尚未终局。"
          ]
        }
      },
      {
        "id": "act5_q1",
        "actId": "act5",
        "order": 13,
        "title": "玄火破妄",
        "requiredLevel": 45,
        "npcId": "bai_zhi",
        "npcName": "医女白芷",
        "objectiveText": "荒神境击穿躯干物免精英 1 次",
        "targetType": "elemental_pierce_hell",
        "targetKey": "hell",
        "targetCount": 1,
        "rewardSummary": "元素涂矢膏充能效率永久 +25%",
        "rewards": {
          "coatingChargeBonusPct": 0.25
        },
        "introLines": [
          "荒神境罡风蚀骨，全抗性骤降五成，更现凡铁难伤的金身荒怪。",
          "寻常羽箭射其躯干尽数折断，唯借赤焰寒霜涂矢或直贯眉心方能破防。",
          "携这批特炼灵膏入阵试箭，带回荒神晶屑，我为你改良丹方。"
        ],
        "choices": [
          {
            "id": "precise",
            "tag": "精准",
            "text": "金身亦有命门，看我附火一箭破其虚妄。",
            "reply": "切记凝神屏息再松弦，莫在双词缀荒怪面前空耗内力。"
          },
          {
            "id": "trust",
            "tag": "信赖",
            "text": "有白芷姑娘的灵膏相助，物免亦非铁板。",
            "reply": "药炉不熄，后援不断，愿你每一箭皆如流星破夜。"
          }
        ],
        "outroLines": [
          "荒神晶屑入炉，阴阳相济，往后涂矢灵膏的凝练威能可再增二成五。",
          "青丘灵狐似在晶屑中嗅到了天柱窃贼的气息，速去听它一言。"
        ],
        "dialogue": {
          "lines": [
            "荒神境罡风蚀骨，全抗性骤降五成，更现凡铁难伤的金身荒怪。",
            "寻常羽箭射其躯干尽数折断，唯借赤焰寒霜涂矢或直贯眉心方能破防。",
            "携这批特炼灵膏入阵试箭，带回荒神晶屑，我为你改良丹方。"
          ],
          "choices": [
            {
              "id": "precise",
              "tag": "精准",
              "text": "金身亦有命门，看我附火一箭破其虚妄。",
              "reply": "切记凝神屏息再松弦，莫在双词缀荒怪面前空耗内力。"
            },
            {
              "id": "trust",
              "tag": "信赖",
              "text": "有白芷姑娘的灵膏相助，物免亦非铁板。",
              "reply": "药炉不熄，后援不断，愿你每一箭皆如流星破夜。"
            }
          ],
          "outroLines": [
            "荒神晶屑入炉，阴阳相济，往后涂矢灵膏的凝练威能可再增二成五。",
            "青丘灵狐似在晶屑中嗅到了天柱窃贼的气息，速去听它一言。"
          ]
        }
      },
      {
        "id": "act5_q2",
        "actId": "act5",
        "order": 14,
        "title": "九尾窥天",
        "requiredLevel": 50,
        "npcId": "qingqiu_fox",
        "npcName": "青丘灵狐",
        "objectiveText": "讨伐荒神境首领 1 次",
        "targetType": "hunt_realm_boss",
        "targetKey": "hell",
        "targetCount": 1,
        "rewardSummary": "青丘秘契（永久寻宝率 +15%）",
        "rewards": {
          "unlocks": [
            "tower_jiedu"
          ],
          "permanentMf": 15
        },
        "introLines": [
          "负命人，你以为十年前不周山裂隙是无故崩开的么？",
          "有一尊双生魔影暗中抽走了镇山古印，才逼得苍梧子以身饲凶。",
          "去荒神境猎取一枚首领妖瞳予我，九尾为你照见通天塔顶的真容。"
        ],
        "choices": [
          {
            "id": "stern",
            "tag": "凛然",
            "text": "害苦师尊的幕后元凶，终算露出了狐尾。",
            "reply": "咯咯，它窃取众凶残魂筑起十层通天塔，正等你自投罗网呢。"
          },
          {
            "id": "strategy",
            "tag": "问策",
            "text": "妖瞳易取，不知双生魔影有何破绽？",
            "reply": "先取妖瞳缔结青丘秘契，我教你一眼辨出天地间的暗金气运。"
          }
        ],
        "outroLines": [
          "秘契已成，灵眸开阖间，山海遗落的暗金古宝皆难逃你法眼。",
          "看清了——塔顶魔神每逢重创便化出幽紫幻身，不碎幻影难伤真身！"
        ],
        "dialogue": {
          "lines": [
            "负命人，你以为十年前不周山裂隙是无故崩开的么？",
            "有一尊双生魔影暗中抽走了镇山古印，才逼得苍梧子以身饲凶。",
            "去荒神境猎取一枚首领妖瞳予我，九尾为你照见通天塔顶的真容。"
          ],
          "choices": [
            {
              "id": "stern",
              "tag": "凛然",
              "text": "害苦师尊的幕后元凶，终算露出了狐尾。",
              "reply": "咯咯，它窃取众凶残魂筑起十层通天塔，正等你自投罗网呢。"
            },
            {
              "id": "strategy",
              "tag": "问策",
              "text": "妖瞳易取，不知双生魔影有何破绽？",
              "reply": "先取妖瞳缔结青丘秘契，我教你一眼辨出天地间的暗金气运。"
            }
          ],
          "outroLines": [
            "秘契已成，灵眸开阖间，山海遗落的暗金古宝皆难逃你法眼。",
            "看清了——塔顶魔神每逢重创便化出幽紫幻身，不碎幻影难伤真身！"
          ]
        }
      },
      {
        "id": "act5_q3",
        "actId": "act5",
        "order": 15,
        "title": "天柱封圣",
        "requiredLevel": 60,
        "npcId": "xiao_hanyi",
        "npcName": "萧寒衣",
        "objectiveText": "通天塔第十层击败双生魔影",
        "targetType": "tower_floor10_clear",
        "targetKey": "floor10",
        "targetCount": 1,
        "rewardSummary": "暗金流光称号【山海封圣·守山神羿】，永久潜能 +5",
        "rewards": {
          "permanentAttrPoints": 5,
          "unlockTitle": "山海封圣·守山神羿"
        },
        "introLines": [
          "修行六十重终臻化境，不周天柱之巅，群凶残魂与双生魔影已现。",
          "虚妄紫影与魔神真身同命相系，先碎幻影夺其气机，方能洞穿命门。",
          "登临第十层吧，苍梧子未竟的守山之诺，今日由你一箭定鼎。"
        ],
        "choices": [
          {
            "id": "ascend",
            "tag": "封圣",
            "text": "山海浩劫，便在此巅一箭终结！",
            "reply": "风起不周，萧某在塔下拭剑温酒，静听绝顶弦音破苍穹！"
          },
          {
            "id": "legacy",
            "tag": "承志",
            "text": "师尊未走完的路，今日由我封顶。",
            "reply": "青出于蓝而胜于蓝，苍梧在天有灵，当可彻底瞑目了。"
          }
        ],
        "outroLines": [
          "一箭穿云，双影俱灭，不周天柱裂隙终复百年清宁。",
          "自今日起，苍梧薪火相传，山海守山神羿之名当归于你。"
        ],
        "dialogue": {
          "lines": [
            "修行六十重终臻化境，不周天柱之巅，群凶残魂与双生魔影已现。",
            "虚妄紫影与魔神真身同命相系，先碎幻影夺其气机，方能洞穿命门。",
            "登临第十层吧，苍梧子未竟的守山之诺，今日由你一箭定鼎。"
          ],
          "choices": [
            {
              "id": "ascend",
              "tag": "封圣",
              "text": "山海浩劫，便在此巅一箭终结！",
              "reply": "风起不周，萧某在塔下拭剑温酒，静听绝顶弦音破苍穹！"
            },
            {
              "id": "legacy",
              "tag": "承志",
              "text": "师尊未走完的路，今日由我封顶。",
              "reply": "青出于蓝而胜于蓝，苍梧在天有灵，当可彻底瞑目了。"
            }
          ],
          "outroLines": [
            "一箭穿云，双影俱灭，不周天柱裂隙终复百年清宁。",
            "自今日起，苍梧薪火相传，山海守山神羿之名当归于你。"
          ]
        }
      }
    ],
    "npcTestimonies": {
      "su_yueniang": {
        "stage1_arrival": [
          "十年前苍梧大哥提弓出村，只留下一句莫等，灯花却结了三千夜。"
        ],
        "stage2_truth": [
          "原来他宁背十年骂名也不肯踏入客栈半步，是怕体内凶煞伤了乡邻。"
        ],
        "stage3_endgame": [
          "村口青松已添新绿，孩子，去不周山巅替他看一眼太平人间吧。"
        ]
      },
      "tieshou_laohu": {
        "stage1_arrival": [
          "老夫打了一辈子铁，苍梧子的弓弦非外力可断，必是自毁明志！"
        ],
        "stage2_truth": [
          "好一个傻兄弟！拿心脉当铁笼锁饕餮，老夫定用最好的陨铁送他解脱！"
        ],
        "stage3_endgame": [
          "百炼炉火已烧至纯青，去把塔顶那装神弄鬼的魔影射个对穿！"
        ]
      },
      "bai_zhi": {
        "stage1_arrival": [
          "清心草可压百毒，却压不住上古凶煞，前辈当年究竟吞下了何物？"
        ],
        "stage2_truth": [
          "以凡躯困凶魂整整十载，医书从未载过这般惨烈而慈悲的护山之法。"
        ],
        "stage3_endgame": [
          "寒霜赤焰皆已满瓶，无论荒神金身多坚，都挡不住你指尖锋芒。"
        ]
      },
      "shen_qingming": {
        "stage1_arrival": [
          "茶汤浮沫乱如急弦，山雨欲来，持弓小友不妨饮盏清茗稳住气海。"
        ],
        "stage2_truth": [
          "昔年与苍梧对弈煎茶，便知他外冷内热，断不会做背弃山海之人。"
        ],
        "stage3_endgame": [
          "水沸三沸即止，弓开满月则发，通天绝顶亦不过一盏茶的定力。"
        ]
      },
      "river_fisher": {
        "stage1_arrival": [
          "寒江水暖鱼先知，水底暗流汹涌，青松村平静的日头不多喽。"
        ],
        "stage2_truth": [
          "当年渡口抛珠救江之人果真是他，身陷泥淖犹记苍生，真国士也。"
        ],
        "stage3_endgame": [
          "大鱼都在风浪最急处，收好满袋灵珠，去天柱之巅起你的最后一竿。"
        ]
      },
      "zheng_paoding": {
        "stage1_arrival": [
          "兽肉带煞便发酸发苦，最近林子里的野味，连下刀都觉得膈手！"
        ],
        "stage2_truth": [
          "难怪他过雪山而不入我庖厨！待斩了饕餮，郑某摆十桌全席祭他英魂！"
        ],
        "stage3_endgame": [
          "荒神境寒煞蚀骨，切记饱餐御膳再登塔，吃饱了才有力气拉满神弓！"
        ]
      },
      "lu_qingzhou": {
        "stage1_arrival": [
          "走南闯北十年，今年各处山道的精怪最邪门，货郎担子都快挑不动了。"
        ],
        "stage2_truth": [
          "十年前前辈付我重金寄存辟邪囊，原来早把后路全给你铺好了！"
        ],
        "stage3_endgame": [
          "天下奇珍尽汇青松村，等你登顶封圣归来，头一份暗金战利品我包圆！"
        ]
      },
      "xiao_hanyi": {
        "stage1_arrival": [
          "我的剑只认强者。想越过绝顶风口追查真相，先让你的箭追上朔风。"
        ],
        "stage2_truth": [
          "以一人残躯镇一世凶神，苍梧子这一局，萧某佩服得五体投地。"
        ],
        "stage3_endgame": [
          "通天塔十层凶险万状，留神双生紫影，山海百年的剑与弓皆系于你身。"
        ]
      },
      "qingqiu_fox": {
        "stage1_arrival": [
          "负命人身上有故人的味道，黑煞缠心却灵台未泯，真是一出好戏。"
        ],
        "stage2_truth": [
          "锁魂石碎，饕餮将醒，但藏在阴影后面偷印的贼子还没露面呢。"
        ],
        "stage3_endgame": [
          "九尾已嗅到天柱之巅的幻影妖气，碎虚妄而后斩真身，莫被迷了眼。"
        ]
      }
    }
  },
  "professions": {
    "schemaVersion": "2.0.0",
    "zeroUgcCompliant": true,
    "fishing": {
      "id": "fishing",
      "name": "古渡垂钓",
      "npcId": "river_fisher",
      "npcName": "江畔渔翁",
      "unlockQuestId": "act2_q1",
      "durationSec": 35,
      "holdTargetSec": 2.5,
      "iaaPlacementId": "prof_fishing_golden_hook",
      "iaaRewardName": "龙涎金钩",
      "fishPool": [
        {
          "id": "fish_yellow_carp",
          "name": "金鳞黄河鲤",
          "rarity": "rare",
          "weight": 42,
          "sellPrice": 18,
          "desc": "黄河古渡金鳞灵鱼，入锅煨羹醒神抗煞。"
        },
        {
          "id": "fish_frost_turtle",
          "name": "寒潭玄龟",
          "rarity": "rare",
          "weight": 26,
          "sellPrice": 28,
          "desc": "寒潭深处灵龟，煨汤可大幅抵御寒毒煞气。"
        },
        {
          "id": "fish_red_bream",
          "name": "赤尾鲂",
          "rarity": "magic",
          "weight": 32,
          "sellPrice": 12,
          "desc": "肉质清甜的赤尾河鲂，御膳常用鲜材。"
        }
      ],
      "pearlPool": [
        {
          "pearlId": "pearl_water_jade",
          "name": "避水寒玉珠",
          "charmType": "small_charm",
          "rarity": "rare",
          "allResist": 9,
          "mf": 4,
          "atk": 2,
          "desc": "伴生寒玉灵珠，常驻护身符专袋提升全抗与寻宝吉运。"
        },
        {
          "pearlId": "pearl_wind_chaser",
          "name": "追风灵珠",
          "charmType": "small_charm",
          "rarity": "rare",
          "shenfaBonus": 5,
          "qiRegenBonus": 2,
          "mf": 5,
          "atk": 3,
          "desc": "古渡灵气凝成的追风宝珠，常驻护身符专袋加快回气与身法。"
        }
      ],
      "matrixBaitItem": {
        "itemId": "bait_musk_liver",
        "name": "山海麝香肝饵",
        "rarity": "magic"
      }
    },
    "mining": {
      "id": "mining",
      "name": "灵脉挖矿",
      "npcId": "tieshou_laohu",
      "npcName": "铁手老胡",
      "unlockQuestId": "act1_q1",
      "durationSec": 40,
      "gridSize": 9,
      "molePenaltySec": 3,
      "dailyStaminaMax": 3,
      "iaaPlacementId": "prof_mining_mountain_pick",
      "iaaRewardName": "开山神镐",
      "iaaDailyLimit": 2,
      "ores": [
        {
          "id": "ore_cold_iron",
          "name": "寒铁矿",
          "color": "#8be9fd",
          "rarity": "magic",
          "weight": 55,
          "sellPrice": 8
        },
        {
          "id": "ore_crimson_copper",
          "name": "赤铜髓",
          "color": "#ffb86c",
          "rarity": "rare",
          "weight": 32,
          "sellPrice": 16
        },
        {
          "id": "ore_buzhou_meteor",
          "name": "不周陨铁",
          "color": "#bd93f9",
          "rarity": "unique",
          "weight": 13,
          "sellPrice": 35
        }
      ],
      "steppedBows": [
        {
          "recipeId": "bow_step_20",
          "name": "寒铁·落雁重弓",
          "tierLevel": 20,
          "costMaterials": {
            "ore_cold_iron": 6
          },
          "costGold": 80,
          "item": {
            "templateId": "step_bow_20",
            "name": "寒铁·落雁重弓",
            "slot": "mainHand",
            "subType": "two_hand_bow",
            "rarity": "rare",
            "requirements": {
              "bili": 35
            },
            "stats": {
              "atk": 36,
              "armorPen": 10,
              "allResist": 6,
              "mf": 12
            }
          }
        },
        {
          "recipeId": "bow_step_40",
          "name": "赤铜·裂云神弓",
          "tierLevel": 40,
          "costMaterials": {
            "ore_crimson_copper": 6,
            "ore_cold_iron": 4
          },
          "costGold": 180,
          "item": {
            "templateId": "step_bow_40",
            "name": "赤铜·裂云神弓",
            "slot": "mainHand",
            "subType": "two_hand_bow",
            "rarity": "rare",
            "requirements": {
              "bili": 55
            },
            "stats": {
              "atk": 50,
              "armorPen": 16,
              "allResist": 10,
              "bossDmgBonus": 0.16,
              "mf": 18
            }
          }
        },
        {
          "recipeId": "bow_step_60",
          "name": "不周·陨铁镇岳弓",
          "tierLevel": 60,
          "costMaterials": {
            "ore_buzhou_meteor": 4,
            "ore_crimson_copper": 4
          },
          "costGold": 320,
          "item": {
            "templateId": "step_bow_60",
            "name": "不周·陨铁镇岳弓",
            "slot": "mainHand",
            "subType": "two_hand_bow",
            "rarity": "unique",
            "requirements": {
              "bili": 80
            },
            "stats": {
              "atk": 68,
              "armorPen": 24,
              "allResist": 14,
              "bossDmgBonus": 0.24,
              "mf": 24
            }
          }
        }
      ],
      "meteorArrowRecipe": {
        "id": "craft_meteor_arrows",
        "name": "破甲陨铁箭簇",
        "outputItemId": "arrow_meteor_pierce",
        "outputQty": 12,
        "costMaterials": {
          "ore_cold_iron": 2,
          "ore_crimson_copper": 1
        },
        "costGold": 25,
        "desc": "无视凶兽与荒神境石肤减伤，额外附加十八点破甲。"
      },
      "reforgeCost": {
        "oreId": "ore_buzhou_meteor",
        "oreQty": 1,
        "gold": 35
      }
    },
    "cooking": {
      "id": "cooking",
      "name": "御膳烹饪",
      "npcId": "zheng_paoding",
      "npcName": "郑庖丁",
      "unlockQuestId": "act2_q2",
      "durationSec": 30,
      "sweetMin": 42,
      "sweetMax": 68,
      "firstTasteHpBonus": 10,
      "maxFirstTasteHpTotal": 40,
      "iaaPlacementId": "prof_cooking_royal_aid",
      "iaaRewardName": "御厨神助",
      "dishes": [
        {
          "id": "dish_roasted_venison",
          "name": "芦雪庵炙鹿肉",
          "costMaterials": {
            "meat_deer": 1,
            "fish_red_bream": 1
          },
          "altCostMaterials": {
            "meat_hare": 2
          },
          "resistBonus": 25,
          "tempMaxHpBonus": 20,
          "atkBonus": 6,
          "durationRounds": 3,
          "desc": "连护三局全抗性加二十五、临时气血加二十，首尝极品永久气血加十。"
        },
        {
          "id": "dish_warm_cold_soup",
          "name": "暖身抗寒羹",
          "costMaterials": {
            "meat_hare": 1,
            "fish_red_bream": 1
          },
          "altCostMaterials": {
            "meat_hare": 2
          },
          "resistBonus": 20,
          "tempMaxHpBonus": 15,
          "atkBonus": 4,
          "durationRounds": 3,
          "desc": "连护三局全抗性加二十、临时气血加十五，雪巅御寒固脉必备。"
        },
        {
          "id": "dish_braised_bear_paw",
          "name": "御制红焖熊掌",
          "costMaterials": {
            "meat_boss_paw": 1,
            "fish_yellow_carp": 1
          },
          "altCostMaterials": {
            "meat_boar": 2
          },
          "resistBonus": 40,
          "tempMaxHpBonus": 35,
          "atkBonus": 10,
          "durationRounds": 3,
          "desc": "连护三局全抗性加四十、临时气血加三十五，首尝极品永久气血加十。"
        },
        {
          "id": "dish_golden_carp_soup",
          "name": "金鳞醒神羹",
          "costMaterials": {
            "fish_yellow_carp": 1,
            "meat_hare": 1
          },
          "altCostMaterials": {
            "fish_yellow_carp": 1
          },
          "resistBonus": 32,
          "tempMaxHpBonus": 25,
          "qiRegenBonus": 4,
          "atkBonus": 4,
          "durationRounds": 3,
          "desc": "连护三局全抗性加三十二、临时气血加二十五并加快回气。"
        },
        {
          "id": "dish_frost_turtle_broth",
          "name": "寒潭玄龟汤",
          "costMaterials": {
            "fish_frost_turtle": 1,
            "meat_deer": 1
          },
          "altCostMaterials": {
            "fish_frost_turtle": 1
          },
          "resistBonus": 45,
          "tempMaxHpBonus": 40,
          "atkBonus": 5,
          "durationRounds": 3,
          "desc": "连护三局全抗性加四十五、临时气血加四十，荒神境硬抗寒煞上品。"
        }
      ]
    },
    "alchemy": {
      "id": "alchemy",
      "name": "本草炼金",
      "npcId": "bai_zhi",
      "npcName": "医女白芷",
      "unlockQuestId": "act3_q1",
      "durationSec": 32,
      "iaaPlacementId": "prof_alchemy_purple_fire",
      "iaaRewardName": "太乙紫火",
      "recipes": [
        {
          "id": "coat_crimson_flame",
          "name": "赤焰涂矢膏",
          "kind": "coating",
          "element": "fire",
          "baseCharges": 12,
          "costMaterials": {
            "herb_snake_gall": 1
          },
          "costGold": 22,
          "desc": "附魔十二支羽箭：灼烧连爆并全额击穿荒神境躯干玄甲物免。"
        },
        {
          "id": "coat_frost_venom",
          "name": "寒霜淬毒露",
          "kind": "coating",
          "element": "frost",
          "baseCharges": 12,
          "costMaterials": {
            "herb_snake_gall": 1
          },
          "costGold": 24,
          "desc": "附魔十二支羽箭：寒霜减速破甲并全额击穿躯干玄甲物免。"
        },
        {
          "id": "coat_thunder_ward",
          "name": "惊雷破煞散",
          "kind": "coating",
          "element": "thunder",
          "baseCharges": 12,
          "costMaterials": {
            "herb_bear_gall": 1
          },
          "costGold": 32,
          "desc": "附魔十二支羽箭：连锁落雷并全额击穿荒神境躯干玄甲物免。"
        },
        {
          "id": "item_taixu_elixir",
          "name": "太乙紫金丹",
          "kind": "elixir",
          "healRatio": 0.6,
          "qiRatio": 0.6,
          "costMaterials": {
            "herb_morning_dew": 1
          },
          "costGold": 28,
          "desc": "猎场腰带栏瞬服：立刻回复六成气血与六成丹田内力。"
        },
        {
          "id": "item_xisui_pill",
          "name": "洗髓易筋丹",
          "kind": "respec",
          "costMaterials": {
            "herb_bear_gall": 1
          },
          "costGold": 45,
          "desc": "潜能修行面板服食：无损归还全部已分配四维潜能点数。"
        }
      ]
    },
    "willowArchery": {
      "id": "willow_archery",
      "name": "百步穿杨·射柳戏",
      "durationSec": 90,
      "baseArrows": 5,
      "iaaPlacementId": "prof_willow_extra_arrows",
      "iaaExtraArrows": 2,
      "challenges": [
        {
          "id": "willow_coin",
          "name": "顺风悬丝铜钱",
          "targetRadius": 18,
          "points": 100,
          "hint": "随风轻摆，看准中孔一箭穿绳"
        },
        {
          "id": "willow_lanterns",
          "name": "一箭连穿三走马灯",
          "targetRadius": 22,
          "points": 150,
          "hint": "待三盏灯影重合刹那松弦"
        },
        {
          "id": "willow_fruit",
          "name": "反弹石壁落果枝",
          "targetRadius": 20,
          "points": 150,
          "hint": "借崖壁反角巧击山果枝头"
        }
      ],
      "clearRewards": {
        "gold": 45,
        "materials": {
          "herb_morning_dew": 1,
          "bait_musk_liver": 2
        }
      }
    },
    "dailyThreeLots": {
      "title": "今日山海三签",
      "chestName": "守山日俸匣",
      "goals": [
        {
          "id": "lot_leisure",
          "label": "完成一局射柳戏或古渡垂钓",
          "target": 1
        },
        {
          "id": "lot_craft",
          "label": "锻造、烹饪或炼丹任意一次",
          "target": 1
        },
        {
          "id": "lot_weakspot",
          "label": "猎场或通天塔累计要害命中八次",
          "target": 8
        }
      ],
      "rewards": {
        "gold": 80,
        "materials": {
          "arrow_armor_pierce": 6,
          "ore_cold_iron": 2,
          "herb_morning_dew": 1
        }
      }
    },
    "towerContracts": {
      "maxJieDu": 10,
      "contracts": [
        {
          "id": "wind_turbulence",
          "name": "朔风乱流",
          "jieDuWeight": 3,
          "desc": "周期性剧烈侧风改道，考验听风预判。",
          "dropBonusPct": 15
        },
        {
          "id": "phantom_mirror",
          "name": "幻影迷踪",
          "jieDuWeight": 4,
          "desc": "第十层魔神于八成、五成五、三成气血三段召分身。",
          "dropBonusPct": 22
        },
        {
          "id": "iron_shell",
          "name": "玄甲护体",
          "jieDuWeight": 3,
          "desc": "非要害普通物理伤害降低五成，须瞄要害或元素涂矢。",
          "dropBonusPct": 18
        }
      ]
    }
  }
};
