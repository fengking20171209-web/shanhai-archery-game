#!/usr/bin/env python3
"""
《山海猎魂录》:18090 实机浏览器全链路验收与三组核心截图脚本
验证并落盘至 tools/web_preview/_smoke_shots/：
  (1) verify_01_defeat_settlement.png — 战败力竭归营激励页（严禁空宝箱）
  (2) verify_02a_camp_wounded_regen.png — 营地残血跳动恢复 + 药圃「可调息」高亮
      verify_02b_herbarium_shen_solemn.png — 药圃司巫沈清茗治疗前关切态 + 施针/固本灵汤
      verify_02c_herbarium_shen_healed_soup.png — 施针/煲汤满血后沈清茗温润展颜态 + 翠金治疗粒子 + 固本+15%
  (3) verify_03a_combat_focus_refill_orbs.png — 战斗满弦怒目+金焰框 + 侠客援手补箭零重叠 + 流光血灵球
      verify_03b_combat_warcry_shen_whisper.png — 战斗高光战吼气泡 + 沈清茗右上1.5s破招传音 + 流光血灵球
      verify_03c_combat_grit_lowhp.png — 战斗咬牙重创+暗红裂纹脉动 + 沈清茗残血嘱托 + 危急红球
"""

import json
import os
import sys
import time

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "tools"))
from smoke_web_preview import open_smoke_page_ctx, SHOT_DIR, URL  # noqa: E402


def rects_overlap(a, b):
    if not a or not b:
        return False
    return a["x"] < (b["x"] + b["w"]) and (a["x"] + a["w"]) > b["x"] and a["y"] < (b["y"] + b["h"]) and (a["y"] + a["h"]) > b["y"]


def tap_canvas_target(page, target_id):
    rect = page.evaluate(
        """(tid) => {
            const snap = window.__SHANHAI_RUNTIME__.getStateSnapshot();
            const hit = (snap.hitTargets || []).find((t) => t.id === tid);
            if (!hit) return null;
            const c = document.getElementById('game-canvas').getBoundingClientRect();
            return {
                x: c.left + (hit.x + hit.w * 0.5) * (c.width / snap.metrics.windowWidth),
                y: c.top + (hit.y + hit.h * 0.5) * (c.height / snap.metrics.windowHeight)
            };
        }""",
        target_id,
    )
    assert rect is not None, f"Canvas hitTarget '{target_id}' not found"
    page.mouse.click(rect["x"], rect["y"])
    time.sleep(0.18)


def main():
    os.makedirs(SHOT_DIR, exist_ok=True)
    console_errors = []
    page_errors = []
    bad_responses = []
    portrait_responses = {}

    with open_smoke_page_ctx() as page:
        page.on("console", lambda msg: console_errors.append(msg.text) if msg.type == "error" else None)
        page.on("pageerror", lambda err: page_errors.append(str(err)))

        def on_resp(resp):
            if resp.status >= 400:
                bad_responses.append({"url": resp.url, "status": resp.status})
            if "/portraits/" in resp.url:
                portrait_responses[resp.url.split("/")[-1]] = resp.status

        page.on("response", on_resp)
        page.goto(URL, wait_until="load")
        time.sleep(0.9)

        # 确认脱离玩法的旧测试按钮已移除
        has_legacy_btn = page.evaluate("() => Boolean(document.getElementById('btn-preview-hero-portrait'))")
        assert not has_legacy_btn, "Legacy btn-preview-hero-portrait must be removed from index.html"

        # 预热 pkg_loot 分包全部 6 张整图立绘
        page.evaluate(
            """() => {
                const rt = window.__SHANHAI_RUNTIME__;
                rt.triggerCombatSituationsForPreview('focus');
                rt.triggerCombatSituationsForPreview('grit');
                rt.triggerCombatSituationsForPreview('warcry');
            }"""
        )
        time.sleep(0.9)

        stage = page.locator("#phone-stage")

        # ==================== (1) 战败力竭归营激励页 ====================
        defeat_res = page.evaluate(
            """() => {
                const rt = window.__SHANHAI_RUNTIME__;
                const beforeChest = rt.getAudioDebugStatus().chestOpenCount;
                const res = rt.triggerDefeatSettlementForPreview({ removedPct: 78 });
                const afterChest = rt.getAudioDebugStatus().chestOpenCount;
                return { res, beforeChest, afterChest };
            }"""
        )
        time.sleep(0.25)
        assert defeat_res["res"]["modalType"] == "defeatSettlement", f"Expected defeatSettlement, got {defeat_res}"
        assert defeat_res["afterChest"] == defeat_res["beforeChest"], "Defeat must NEVER trigger chest_open"
        assert defeat_res["res"]["campHealth"]["wounded"] is True
        assert 0.24 <= defeat_res["res"]["campHealth"]["ratio"] <= 0.27, f"Right after defeat must be 25%, got {defeat_res['res']['campHealth']}"
        shot1 = os.path.join(SHOT_DIR, "verify_01_defeat_settlement.png")
        stage.screenshot(path=shot1)

        # 校验 0 战利品也严禁弹空箱子
        zero_res = page.evaluate("() => window.__SHANHAI_RUNTIME__.openDiabloChestLockerForPreview({ items: [] })")
        assert zero_res["modalType"] == "defeatSettlement", f"Zero loot must route to defeatSettlement, got {zero_res}"

        # ==================== (2A) 营地残血跳动恢复 + 药圃高亮「可调息」 ====================
        tap_canvas_target(page, "defeat_return_camp_btn")
        time.sleep(0.20)
        hp_t0 = page.evaluate("() => window.__SHANHAI_RUNTIME__.getCampHealthSnapshot()")
        assert hp_t0["wounded"] is True and 0.25 <= hp_t0["ratio"] <= 0.60, f"Expected recovering wounded HP, got {hp_t0}"
        camp_layout = page.evaluate("() => window.__SHANHAI_RUNTIME__.getStateSnapshot().campLayout")
        assert camp_layout["fitsSingleScreen"] is True, f"Camp layout overflowed: {camp_layout}"
        shot2a = os.path.join(SHOT_DIR, "verify_02a_camp_wounded_regen.png")
        stage.screenshot(path=shot2a)

        # 等待真实时钟 2.2 秒，断言时间戳自然回血严格跳动上升
        time.sleep(2.2)
        hp_t1 = page.evaluate("() => window.__SHANHAI_RUNTIME__.getCampHealthSnapshot()")
        delta_hp = hp_t1["hpFloat"] - hp_t0["hpFloat"]
        assert delta_hp > 2.5, f"Real-time timestamp regen must tick upward, delta={delta_hp}, t0={hp_t0}, t1={hp_t1}"

        # ==================== (2B) 药圃沈清茗治疗前（关切态 solemn） ====================
        tap_canvas_target(page, "building_herbarium")
        time.sleep(0.45)
        herb_before = page.evaluate(
            """() => {
                const rt = window.__SHANHAI_RUNTIME__;
                return {
                    modalType: rt.getStateSnapshot().modalType,
                    guideState: rt.getPortraitSystemState().guide.effectiveState,
                    campHealth: rt.getCampHealthSnapshot()
                };
            }"""
        )
        assert herb_before["modalType"] == "herbarium"
        assert herb_before["guideState"] == "solemn", f"Expected solemn before heal, got {herb_before}"
        shot2b = os.path.join(SHOT_DIR, "verify_02b_herbarium_shen_solemn.png")
        stage.screenshot(path=shot2b)

        # ==================== (2C) 药圃免费施针 & 熬制固本灵汤（温润展颜态 idle + 翠金粒子 + +15%气血） ====================
        tap_canvas_target(page, "herb_acupuncture_btn")
        time.sleep(0.15)
        after_acu = page.evaluate(
            """() => ({
                campHealth: window.__SHANHAI_RUNTIME__.getCampHealthSnapshot(),
                guideState: window.__SHANHAI_RUNTIME__.getPortraitSystemState().guide.effectiveState
            })"""
        )
        assert after_acu["campHealth"]["wounded"] is False, f"Acupuncture must heal to full: {after_acu}"
        assert after_acu["guideState"] == "idle", f"Shen Qingming must switch to idle after heal: {after_acu}"

        # 再点击「熬制固本灵汤」（消耗战败保底获得的山猪肉×1，附加 +15% 护体气血上限 + 翠金粒子）
        tap_canvas_target(page, "herb_soup_btn")
        time.sleep(0.18)
        after_soup = page.evaluate(
            """() => ({
                campHealth: window.__SHANHAI_RUNTIME__.getCampHealthSnapshot(),
                guideState: window.__SHANHAI_RUNTIME__.getPortraitSystemState().guide.effectiveState
            })"""
        )
        assert after_soup["campHealth"]["soupBuffActive"] is True, f"Soup buff must be active: {after_soup}"
        assert after_soup["guideState"] == "idle"
        shot2c = os.path.join(SHOT_DIR, "verify_02c_herbarium_shen_healed_soup.png")
        stage.screenshot(path=shot2c)

        # ==================== (3A) 战斗满弦怒目+金焰框 + 「侠客援手补箭」零重叠 + 流光血灵球 ====================
        sit_focus = page.evaluate("() => window.__SHANHAI_RUNTIME__.triggerCombatSituationsForPreview('focus')")
        time.sleep(0.22)
        assert sit_focus["portrait"]["hero"]["effectiveState"] == "focus", f"Expected focus, got {sit_focus['portrait']}"
        lay = sit_focus["huntHudLayout"]
        pairs = [
            ("refill", "heroPortrait"),
            ("refill", "skillNormal"),
            ("refill", "skillSlot0"),
            ("refill", "quiverReload"),
            ("refill", "qiBox"),
            ("refill", "elixir"),
            ("refill", "survivalDock"),
            ("refill", "leftOrb"),
            ("heroPortrait", "skillNormal"),
            ("heroPortrait", "quiverReload"),
            ("heroPortrait", "qiBox"),
            ("heroPortrait", "leftOrb"),
        ]
        for a, b in pairs:
            assert not rects_overlap(lay.get(a), lay.get(b)), f"Live HUD overlap {a} vs {b}: {lay.get(a)} vs {lay.get(b)}"
        shot3a = os.path.join(SHOT_DIR, "verify_03a_combat_focus_refill_orbs.png")
        stage.screenshot(path=shot3a)

        # ==================== (3B) 战斗高光战吼气泡 + 沈清茗右上1.5s破招传音 + 流光血灵球 ====================
        sit_warcry = page.evaluate("() => window.__SHANHAI_RUNTIME__.triggerCombatSituationsForPreview('warcry')")
        time.sleep(0.18)
        assert sit_warcry["portrait"]["hero"]["effectiveState"] == "warcry"
        assert sit_warcry["portrait"]["guideWhisper"]["active"] is True
        shot3b = os.path.join(SHOT_DIR, "verify_03b_combat_warcry_shen_whisper.png")
        stage.screenshot(path=shot3b)

        # ==================== (3C) 战斗咬牙重创+暗红裂纹脉动 + 沈清茗残血传音 + 危急红球 ====================
        sit_grit = page.evaluate("() => window.__SHANHAI_RUNTIME__.triggerCombatSituationsForPreview('grit')")
        time.sleep(0.18)
        assert sit_grit["portrait"]["hero"]["effectiveState"] == "grit", f"Expected grit, got {sit_grit['portrait']}"
        assert sit_grit["portrait"]["guideWhisper"]["reason"] == "low_hp"
        shot3c = os.path.join(SHOT_DIR, "verify_03c_combat_grit_lowhp.png")
        stage.screenshot(path=shot3c)

    assert len(console_errors) == 0, f"Console errors: {console_errors}"
    assert len(page_errors) == 0, f"Page errors: {page_errors}"
    assert len(bad_responses) == 0, f"HTTP 4xx/5xx responses: {bad_responses}"

    summary = {
        "status": "PASS",
        "consoleErrors": len(console_errors),
        "pageErrors": len(page_errors),
        "badResponses": len(bad_responses),
        "portraitResponses": portrait_responses,
        "regenTickDeltaHp": round(delta_hp, 2),
        "hpBeforeTick": hp_t0,
        "hpAfterTick": hp_t1,
        "afterAcupuncture": after_acu,
        "afterSoup": after_soup,
        "hudOverlapCount": 0,
        "screenshots": [shot1, shot2a, shot2b, shot2c, shot3a, shot3b, shot3c],
    }
    print(json.dumps(summary, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
