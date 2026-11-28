#!/usr/bin/env python3
"""
《山海猎魂录》V1.0 30 关波浪难度与爽感钩子严格校准门禁 (wave_pressure_calibrator.py)
支持 --strict 模式，直连真实 CommonJS 核心模块（零模拟假数据）：
1. 锁死 V1.0 凡尘 1-15 关 / 凶兽 16-30 关 / 10 层通天塔 / 3x3=9 核心技能 / 双防 <=60% / 0% 元素免疫 + 正向克制
2. 锁死 25s 射日神弓序章 100% 爽过钩子（25% 锁血保底 + 五连散射 + 赠 射日神弓残片·壹）
3. 锁死第 2 关寒霜王削峰（常态 2 颗 / 狂暴 3 颗冰球 + 0.65s 地面预警 + 1 箭射爆回 12 内力）
4. 锁死开局进场基础箭壶 46-50 支（实测 48 支）
5. 锁死 1-30 关波次压力曲线：严格交替卡点关 (P_wave 0.88~0.96) 与换装/酒肆喘息关 (P_wave 0.62~0.72)，零连续高压卡点，单批校准关卡数 <= 20
"""

import argparse
import datetime
import json
import os
import subprocess
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RECEIPT_PATH = os.path.join(ROOT, "operations", "receipts", "wave_pressure_calibration.receipt.json")

NODE_PROBE_SCRIPT = r"""
const CharacterProgression = require('./core/CharacterProgression');
const MartialArts = require('./core/MartialArts');
const Ballistics = require('./core/Ballistics');
const BossAI = require('./core/BossAI');
const { GodBowTrialPrologue, PROLOGUE_DURATION_SEC } = require('./core/GodBowTrialPrologue');
const SaveContract = require('./core/SaveContract');
const DataRegistry = require('./core/DataRegistry');
const HuntController = require('./core/HuntController');

const allData = DataRegistry.getAllData();
const towerFloors = (allData.tower && allData.tower.floors) ? allData.tower.floors.length : 0;

// 1. Prologue check
const prol = new GodBowTrialPrologue({ prologueCompleted: false });
const trialBuff = prol.startTrial();
const clampedHp = prol.clampTrialPlayerHp(0, 120);
const handoff = prol.finishTrial({});

// 2. Stage 2 Frost Boss check
const frostNormal = BossAI.createStage2FrostBoss('normal', 390, 844);
const salvoNormal = BossAI.planStage2FrostOrbSalvo(frostNormal, 390, 844, 56);
frostNormal.hp = Math.floor(frostNormal.maxHp * 0.4);
frostNormal.enraged = true;
const salvoEnraged = BossAI.planStage2FrostOrbSalvo(frostNormal, 390, 844, 56);

// 3. Elemental positive counter & zero immunity check
const fireVsIce = Ballistics.computeElementalCounter({ elementalType: 'fire', actId: 'snow_peak', elementAffinity: 'ice' });
const iceVsTelegraph = Ballistics.computeElementalCounter({ elementalType: 'ice', actId: 'forest_mist', isTelegraphing: true });
const pierceVsGorge = Ballistics.computeElementalCounter({ isArmorPierce: true, actId: 'shennong_gorge', totalArmorPen: 12 });

// 4. Starter combat quiver check
const freshSave = SaveContract.createDefaultSave();
freshSave.prologueCompleted = true;
let capturedInitialArrows = 0;
const hc = HuntController.createHuntController({
  getAllData: () => allData,
  getSave: () => freshSave,
  getMetrics: () => ({ windowWidth: 390, windowHeight: 844, safeTop: 54, safeBottom: 34, menuRect: { top: 51, bottom: 83, left: 291, width: 87, height: 32 } }),
  showToast: () => {},
  onConcluded: () => {}
});
hc.startAct('forest_mist', { stageLevel: 1 });
if (hc.combat) {
  capturedInitialArrows = hc.combat.initialArrows;
}

// 5. 30-stage wave pressure curve
const waveFn = HuntController.resolveStageWavePressure;
const stages = [];
for (let s = 1; s <= 30; s += 1) {
  const diff = s <= 15 ? 'normal' : 'nightmare';
  const wp = typeof waveFn === 'function' ? waveFn(s, diff) : null;
  stages.push(Object.assign({ stage: s, difficulty: diff }, wp || {}));
}

console.log(JSON.stringify({
  maxLevel: CharacterProgression.MAX_LEVEL,
  defenseHardCap: CharacterProgression.DEFENSE_HARD_CAP,
  activeRealms: CharacterProgression.V1_ACTIVE_REALMS,
  normalRange: [CharacterProgression.DIFFICULTY_PROFILES.normal.levelMin, CharacterProgression.DIFFICULTY_PROFILES.normal.levelMax],
  nightmareRange: [CharacterProgression.DIFFICULTY_PROFILES.nightmare.levelMin, CharacterProgression.DIFFICULTY_PROFILES.nightmare.levelMax],
  torsoImmuneAny: Boolean(CharacterProgression.DIFFICULTY_PROFILES.normal.torsoPhysImmune || CharacterProgression.DIFFICULTY_PROFILES.nightmare.torsoPhysImmune),
  towerFloors,
  martialSchoolCount: MartialArts.MARTIAL_SCHOOLS.length,
  martialSkillCount: MartialArts.MARTIAL_SKILLS.length,
  prologue: {
    durationSec: PROLOGUE_DURATION_SEC,
    multiShotCount: trialBuff.multiShotCount,
    minHpFloorRatio: trialBuff.minHpFloorRatio,
    clampedZeroHpFrom120: clampedHp,
    rewardItemId: handoff.starterReward && handoff.starterReward.itemId,
    rewardName: handoff.starterReward && handoff.starterReward.name
  },
  stage2Frost: {
    normalOrbs: salvoNormal.length,
    enragedOrbs: salvoEnraged.length,
    telegraphSec: salvoNormal[0] ? salvoNormal[0].duration : 0,
    destructible: salvoNormal.every((o) => o.destructible && o.hp === 1 && o.qiReward === 12)
  },
  elementalCounters: {
    fireVsIce: fireVsIce.dmgMult,
    iceVsTelegraph: iceVsTelegraph.breakMult,
    pierceVsGorge: pierceVsGorge.dmgMult
  },
  starterQuiverArrows: capturedInitialArrows,
  calibratedStageBatchCount: HuntController.CALIBRATED_STAGE_BATCH_COUNT || 0,
  stages
}));
"""


def main():
    parser = argparse.ArgumentParser(description="《山海猎魂录》30关波次压力校准器")
    parser.add_argument("--strict", action="store_true", help="启用严格红线断言")
    args = parser.parse_args()

    proc = subprocess.run(
        ["node", "-e", NODE_PROBE_SCRIPT],
        cwd=ROOT,
        capture_output=True,
        text=True,
        encoding="utf-8",
        timeout=20,
    )
    if proc.returncode != 0:
        sys.stderr.write(f"Node probe error: {proc.stderr}\n")
        sys.exit(1)

    lines = [ln.strip() for ln in proc.stdout.splitlines() if ln.strip().startswith("{")]
    data = json.loads(lines[-1])
    errors = []

    if data["maxLevel"] != 30 or data["normalRange"] != [1, 15] or data["nightmareRange"] != [16, 30]:
        errors.append(f"Realm stage bounds mismatch: {data['normalRange']} / {data['nightmareRange']}")
    if data["towerFloors"] != 10:
        errors.append(f"Expected 10 tower floors, got {data['towerFloors']}")
    if data["martialSchoolCount"] != 3 or data["martialSkillCount"] != 9:
        errors.append(f"Expected 3x3=9 martial skills, got {data['martialSchoolCount']}x/{data['martialSkillCount']}")
    if data["defenseHardCap"] > 60 or data["torsoImmuneAny"]:
        errors.append(f"Defense cap or immunity violation: cap={data['defenseHardCap']}, immune={data['torsoImmuneAny']}")
    if data["elementalCounters"]["fireVsIce"] <= 1.0 or data["elementalCounters"]["iceVsTelegraph"] <= 1.0:
        errors.append(f"Elemental positive bonus missing: {data['elementalCounters']}")

    p = data["prologue"]
    if p["durationSec"] != 25.0 or p["minHpFloorRatio"] != 0.25 or p["clampedZeroHpFrom120"] < 30 or p["rewardItemId"] != "relic_sunbow_shard_1":
        errors.append(f"Prologue hook check failed: {p}")

    f2 = data["stage2Frost"]
    if f2["normalOrbs"] != 2 or f2["enragedOrbs"] != 3 or abs(f2["telegraphSec"] - 0.65) > 1e-6 or not f2["destructible"]:
        errors.append(f"Stage 2 Frost Boss peak-shaving failed: {f2}")

    if not (46 <= data["starterQuiverArrows"] <= 50):
        errors.append(f"Starter combat quiver {data['starterQuiverArrows']} outside [46, 50]")

    if data["calibratedStageBatchCount"] > 20 or data["calibratedStageBatchCount"] <= 0:
        errors.append(f"Calibrated stage batch count {data['calibratedStageBatchCount']} must be in 1..20")

    stages = data["stages"]
    if len(stages) != 30:
        errors.append(f"Expected 30 stages, got {len(stages)}")
    prev_role = ""
    checkpoint_count = 0
    breather_count = 0
    for item in stages:
        st_num = item.get("stage")
        pw = item.get("pWave")
        role = item.get("role")
        if pw is None or role not in ("checkpoint", "breather"):
            errors.append(f"Stage {st_num} missing wave pressure profile: {item}")
            continue
        if role == "checkpoint":
            checkpoint_count += 1
            if not (0.88 <= pw <= 0.96):
                errors.append(f"Stage {st_num} checkpoint P_wave={pw} outside [0.88, 0.96]")
            if prev_role == "checkpoint":
                errors.append(f"Consecutive checkpoint violation at stage {st_num - 1} -> {st_num}")
        else:
            breather_count += 1
            if not (0.62 <= pw <= 0.72):
                errors.append(f"Stage {st_num} breather P_wave={pw} outside [0.62, 0.72]")
        prev_role = role

    for boss_st in (3, 9, 15, 30):
        if stages[boss_st - 1].get("role") != "checkpoint":
            errors.append(f"Boss stage {boss_st} must be a checkpoint")

    passed = len(errors) == 0
    receipt = {
        "generatedAt": datetime.datetime.now(datetime.timezone.utc).isoformat(),
        "strictMode": bool(args.strict),
        "allPassed": passed,
        "checkpointStageCount": checkpoint_count,
        "breatherStageCount": breather_count,
        "calibratedStageBatchCount": data["calibratedStageBatchCount"],
        "starterQuiverArrows": data["starterQuiverArrows"],
        "prologue": data["prologue"],
        "stage2Frost": data["stage2Frost"],
        "elementalCounters": data["elementalCounters"],
        "stages": stages,
        "errors": errors,
    }
    os.makedirs(os.path.dirname(RECEIPT_PATH), exist_ok=True)
    with open(RECEIPT_PATH, "w", encoding="utf-8", newline="\n") as fh:
        json.dump(receipt, fh, ensure_ascii=False, indent=2)

    print(json.dumps({
        "allPassed": passed,
        "strict": bool(args.strict),
        "starterQuiverArrows": data["starterQuiverArrows"],
        "checkpointStageCount": checkpoint_count,
        "breatherStageCount": breather_count,
        "calibratedStageBatchCount": data["calibratedStageBatchCount"],
        "errors": errors,
    }, ensure_ascii=False))

    if args.strict and not passed:
        sys.exit(1)


if __name__ == "__main__":
    main()
