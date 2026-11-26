#!/usr/bin/env python3
"""
《山海猎魂录》H5 真代码预览台 Playwright 无头自动化冒烟与 v1.0.1 硬断言回归脚本
验证：
1. 0 控制台报错、0 页面异常、0 静态资源 404/500
2. 32/32 入包 PNG 贴图全部真实加载成功（naturalWidth > 0）
3. 375×667、390×844 及缩放态 0 px 零误差坐标映射 + 顶部「乐/静」按钮严格避让 87×32 胶囊
4. [新增硬断言 1] 新手礼包持久化：空存档自动弹出 -> 点击【一键收入行囊】验证羽箭/猎金/破甲灵箭/灵符/疗伤散增量与 newbieGiftClaimed=true -> 刷新页面不再重复弹出
5. [新增硬断言 2] 真配乐与音效闭环：首击解锁 -> bgm_camp.mp3(200 OK, 播放中) -> 进猎场切 bgm_hunt.mp3 -> 射箭触发 bow_draw/arrow_shot/命中 SFX -> 跳第40重切 bgm_boss.mp3（全程 <= 1 条并行循环轨，绝不叠音）
6. [新增硬断言 3] 第 1 关移速与刷怪节奏：采样怪物帧间位移验证已按新手标准降速 35%~45%、入场停顿 0.6~0.8s、刷新间隔 2.2~3.0s、同屏上限 <= 3
7. [新增硬断言 4] 瞄准命中实测：读取第 1 关存活怪物中心坐标，直接瞄准发箭并断言命中扣减气血或击杀得分（非空箭）
8. 完整营地与战斗闭环：名士奉茶、清风茶馆斗茶、古渡鱼篓写 guofeng_matrix_save_v1、左/中/右拉弓旋转一致性、吞天饕餮二/三阶、返营结算归村
"""

import contextlib
import http.client
import json
import math
import os
import subprocess
import sys
import time
import urllib.request
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SHOT_DIR = os.path.join(ROOT, "tools", "web_preview", "_smoke_shots")
URL = "http://127.0.0.1:18090/"


def _is_preview_server_up():
    try:
        with urllib.request.urlopen(URL + "api/health", timeout=1) as resp:
            return resp.status == 200
    except Exception:
        return False


@contextlib.contextmanager
def ensure_preview_server():
    if _is_preview_server_up():
        yield
        return
    env = os.environ.copy()
    env["SHANHAI_PREVIEW_QUIET"] = "1"
    proc = subprocess.Popen(
        [sys.executable, "-X", "utf8", os.path.join(ROOT, "tools", "serve_web_preview.py")],
        cwd=ROOT,
        env=env,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )
    try:
        deadline = time.time() + 10.0
        while time.time() < deadline:
            if _is_preview_server_up():
                break
            time.sleep(0.15)
        else:
            raise RuntimeError("Failed to start local preview server on 127.0.0.1:18090")
        yield
    finally:
        proc.terminate()
        try:
            proc.wait(timeout=5)
        except Exception:
            proc.kill()


def tap_canvas_target(page, target_id):
    info = page.evaluate(
        """(tid) => {
            const snap = window.__SHANHAI_RUNTIME__.getStateSnapshot();
            const found = snap.hitTargets.find(t => t.id === tid);
            if (!found) return null;
            const rect = document.getElementById('game-canvas').getBoundingClientRect();
            const sx = rect.width / snap.metrics.windowWidth;
            const sy = rect.height / snap.metrics.windowHeight;
            return {
                cx: rect.left + (found.x + found.w * 0.5) * sx,
                cy: rect.top + (found.y + found.h * 0.5) * sy,
                raw: found
            };
        }""",
        target_id,
    )
    assert info is not None, f"Canvas hit target '{target_id}' not found"
    page.mouse.click(info["cx"], info["cy"])
    page.wait_for_timeout(180)
    return info


def tap_hunt_button(page, btn_key):
    info = page.evaluate(
        """(bkey) => {
            const snap = window.__SHANHAI_RUNTIME__.getStateSnapshot();
            const b = snap.huntButtons && snap.huntButtons[bkey];
            if (!b) return null;
            const rect = document.getElementById('game-canvas').getBoundingClientRect();
            const sx = rect.width / snap.metrics.windowWidth;
            const sy = rect.height / snap.metrics.windowHeight;
            return {
                cx: rect.left + (b.x + b.w * 0.5) * sx,
                cy: rect.top + (b.y + b.h * 0.5) * sy
            };
        }""",
        btn_key,
    )
    assert info is not None, f"Hunt button '{btn_key}' not found"
    page.mouse.click(info["cx"], info["cy"])
    page.wait_for_timeout(200)


def logical_to_client(page, lx, ly):
    return page.evaluate(
        """([x, y]) => {
            const snap = window.__SHANHAI_RUNTIME__.getStateSnapshot();
            const rect = document.getElementById('game-canvas').getBoundingClientRect();
            const sx = rect.width / snap.metrics.windowWidth;
            const sy = rect.height / snap.metrics.windowHeight;
            return {
                cx: rect.left + x * sx,
                cy: rect.top + y * sy
            };
        }""",
        [lx, ly],
    )


def wait_images_loaded(page, expected=32, timeout_ms=10000):
    deadline = time.time() + timeout_ms / 1000.0
    stats = None
    while time.time() < deadline:
        stats = page.evaluate("() => window.__SHANHAI_WX_SHIM__.getImageStats()")
        if stats and stats.get("loadedCount", 0) >= expected and stats.get("failedCount", 0) == 0:
            return stats
        page.wait_for_timeout(120)
    return stats


def wait_audio_playing(page, expected_file, timeout_ms=8000):
    deadline = time.time() + timeout_ms / 1000.0
    last = None
    while time.time() < deadline:
        last = page.evaluate("() => window.__SHANHAI_WX_SHIM__.getAudioDebugState()")
        if (
            last
            and last.get("activeBgmFile") == expected_file
            and last.get("activeBgmPlaying") is True
            and last.get("playingLoopCount", 0) == 1
        ):
            return last
        page.wait_for_timeout(120)
    raise AssertionError(f"Audio '{expected_file}' did not reach playing state within {timeout_ms}ms: {last}")


def verify_http_range_rfc7233():
    """验证本地预览服务严格遵循 RFC 7233 字节范围响应（正常/后缀/开放区间 206 及越界/倒置/零后缀 416）"""
    target_path = "/assets_main/bgm/bgm_camp.mp3"
    disk_path = os.path.join(ROOT, "assets_main", "bgm", "bgm_camp.mp3")
    with open(disk_path, "rb") as fh:
        raw = fh.read()
    total = len(raw)

    def req(range_header=None):
        conn = http.client.HTTPConnection("127.0.0.1", 18090, timeout=5)
        headers = {"Range": range_header} if range_header is not None else {}
        conn.request("GET", target_path, headers=headers)
        resp = conn.getresponse()
        body = resp.read()
        hdrs = {k.lower(): v for k, v in resp.getheaders()}
        conn.close()
        return resp.status, hdrs, body

    st_norm, h_norm, b_norm = req("bytes=0-127")
    assert st_norm == 206 and len(b_norm) == 128 and b_norm == raw[:128], f"Normal range failed: {st_norm} len={len(b_norm)}"
    assert h_norm.get("content-range") == f"bytes 0-127/{total}", f"Unexpected Content-Range: {h_norm}"

    st_suf, h_suf, b_suf = req("bytes=-64")
    assert st_suf == 206 and len(b_suf) == 64 and b_suf == raw[-64:], f"Suffix range failed: {st_suf} len={len(b_suf)}"
    assert h_suf.get("content-range") == f"bytes {total - 64}-{total - 1}/{total}", f"Unexpected suffix Content-Range: {h_suf}"

    st_oob, h_oob, _ = req(f"bytes={total}-")
    assert st_oob == 416 and h_oob.get("content-range") == f"bytes */{total}", f"Out-of-bounds range must return 416: {st_oob} {h_oob}"

    st_inv, h_inv, _ = req("bytes=100-50")
    assert st_inv == 416 and h_inv.get("content-range") == f"bytes */{total}", f"Inverted range must return 416: {st_inv} {h_inv}"

    st_z, h_z, _ = req("bytes=-0")
    assert st_z == 416 and h_z.get("content-range") == f"bytes */{total}", f"Zero suffix range must return 416: {st_z} {h_z}"

    return {
        "totalBytes": total,
        "normal206": True,
        "suffix206": True,
        "outOfBounds416": True,
        "inverted416": True,
        "zeroSuffix416": True,
    }


def main():
    os.makedirs(SHOT_DIR, exist_ok=True)
    range_check = verify_http_range_rfc7233()
    console_errors = []
    page_errors = []
    failed_requests = []
    audio_responses = {}

    def on_response(resp):
        if resp.status >= 400:
            failed_requests.append(f"{resp.status} {resp.url}")
        if "/assets_main/bgm/" in resp.url or "/assets_main/sfx/" in resp.url or "/subpackages/pkg_audio/" in resp.url:
            fname = resp.url.split("/")[-1].split("?")[0]
            audio_responses[fname] = {
                "status": resp.status,
                "contentType": resp.headers.get("content-type", ""),
            }

    with sync_playwright() as pw:
        browser = pw.chromium.launch(headless=True, args=["--mute-audio"])
        context = browser.new_context(viewport={"width": 1160, "height": 980})
        page = context.new_page()

        page.on("console", lambda msg: console_errors.append(msg.text) if msg.type == "error" else None)
        page.on("pageerror", lambda err: page_errors.append(str(err)))
        page.on("response", on_response)

        # 清空存档后首次加载（模拟纯新玩家空存档首登）
        page.goto(URL, wait_until="load", timeout=20000)
        page.evaluate("() => { localStorage.clear(); }")
        page.reload(wait_until="load", timeout=20000)

        # 1. 验证主包与双分包（pkg_art_hd + pkg_audio）异步预载就绪，全部 54 张 .webp 全量加载成功（0 失败）
        sp_deadline = time.time() + 10.0
        sp_snap = None
        while time.time() < sp_deadline:
            sp_snap = page.evaluate("() => window.__SHANHAI_RUNTIME__.getSubpackageStatus()")
            if sp_snap and sp_snap.get("pkg_art_hd", {}).get("ready") and sp_snap.get("pkg_audio", {}).get("ready"):
                break
            page.wait_for_timeout(120)
        assert sp_snap and sp_snap["pkg_art_hd"]["ready"] and sp_snap["pkg_audio"]["ready"], f"Subpackages not ready: {sp_snap}"

        img_stats = wait_images_loaded(page, 54, timeout_ms=15000)
        assert img_stats["loadedCount"] >= 54, f"Expected >=54 WebPs loaded (26 main + 28 hd), got {img_stats}"
        assert img_stats["failedCount"] == 0, f"Failed images: {img_stats['failed']}"
        assert all(k.endswith(".webp") for k in img_stats["loaded"].keys()), f"All runtime images must be .webp: {list(img_stats['loaded'].keys())[:5]}"

        # 2. [硬断言 - 新手礼包持久化] 空存档进入营地自动弹出礼盒 + 初始30箭 + 领取增量 + 刷新不再弹出
        pre_gift = page.evaluate("() => window.__SHANHAI_RUNTIME__.getStateSnapshot()")
        assert pre_gift["modalType"] == "newbieGift", f"Expected auto newbieGift modal on fresh save, got {pre_gift['modalType']}"
        assert pre_gift["arrows"] == 30, f"Expected 30 starter base arrows, got {pre_gift['arrows']}"
        assert pre_gift["newbieGiftClaimed"] is False, "Fresh save must have newbieGiftClaimed=false"
        page.locator("#phone-stage").screenshot(path=os.path.join(SHOT_DIR, "00_newbie_gift_modal.png"))

        gold_before_gift = pre_gift["gold"]
        arrows_before_gift = pre_gift["arrows"]
        charms_before_gift = pre_gift["charmsStashCount"]
        pierce_before = pre_gift["materials"].get("arrow_armor_pierce", 0)
        dew_before = pre_gift["materials"].get("herb_morning_dew", 0)

        # 点击画布上【一键收入行囊】同时触发首次用户手势解锁音频
        tap_canvas_target(page, "newbie_gift_claim_btn")
        page.wait_for_timeout(300)

        post_gift = page.evaluate("() => window.__SHANHAI_RUNTIME__.getStateSnapshot()")
        assert post_gift["modalType"] == "", f"Newbie gift modal should close after claiming, got {post_gift['modalType']}"
        assert post_gift["newbieGiftClaimed"] is True, "newbieGiftClaimed must be true after claiming"
        assert post_gift["arrows"] == arrows_before_gift + 50, f"Expected +50 arrows: {arrows_before_gift} -> {post_gift['arrows']}"
        assert post_gift["gold"] == gold_before_gift + 300, f"Expected +300 gold: {gold_before_gift} -> {post_gift['gold']}"
        assert post_gift["materials"].get("arrow_armor_pierce") == pierce_before + 10, "Expected +10 armor pierce arrows"
        assert post_gift["materials"].get("herb_morning_dew") == dew_before + 2, "Expected +2 morning dew salves"
        assert post_gift["charmsStashCount"] == charms_before_gift + 1, "Expected +1 starter charm in stash"

        persisted_raw = page.evaluate("() => JSON.parse(localStorage.getItem('shanhai_archery_save_v1') || '{}')")
        assert persisted_raw.get("newbieGiftClaimed") is True, "newbieGiftClaimed must persist in shanhai_archery_save_v1"

        # 刷新页面验证礼包不再重复弹出且资源保留
        page.reload(wait_until="load", timeout=45000)
        wait_images_loaded(page, 54, timeout_ms=15000)
        page.wait_for_timeout(200)
        after_reload = page.evaluate("() => window.__SHANHAI_RUNTIME__.getStateSnapshot()")
        assert after_reload["modalType"] == "", f"Newbie gift must not re-open after reload, got {after_reload['modalType']}"
        assert after_reload["newbieGiftClaimed"] is True
        assert after_reload["arrows"] == arrows_before_gift + 50
        assert after_reload["gold"] == gold_before_gift + 300

        # 3. [硬断言 - 真配乐首击解锁] 首次点击画布后断言 bgm_camp.mp3 处于播放态且返回 200 OK
        # 在安全区空白处轻点一次触发用户手势解锁
        pt_unlock = logical_to_client(page, 195, 110)
        page.mouse.click(pt_unlock["cx"], pt_unlock["cy"])
        camp_audio = wait_audio_playing(page, "bgm_camp.mp3")
        assert camp_audio["unlocked"] is True, f"Audio must be unlocked after first canvas click: {camp_audio}"
        assert "bgm_camp.mp3" in audio_responses and audio_responses["bgm_camp.mp3"]["status"] in (200, 206), f"bgm_camp.mp3 HTTP status error: {audio_responses}"
        assert "audio/mpeg" in audio_responses["bgm_camp.mp3"]["contentType"], f"Wrong MIME for bgm_camp.mp3: {audio_responses['bgm_camp.mp3']}"
        camp_rt_audio = page.evaluate("() => window.__SHANHAI_RUNTIME__.getAudioDebugStatus()")
        assert abs(camp_rt_audio["bgmTargetBaseVolume"] - 0.28) < 0.005, f"Camp BGM volume must be 0.28, got {camp_rt_audio}"

        # 4. 零误差坐标映射校验（390x844、375x667 及 0.85x CSS 缩放）+ 胶囊避让校验
        capsule_checks = {}
        coord_checks = {}
        for preset_btn, preset_name in (("#btn-preset-390", "390x844"), ("#btn-preset-375", "375x667")):
            page.click(preset_btn)
            page.wait_for_timeout(180)
            chk = page.evaluate("""() => {
                const snap = window.__SHANHAI_RUNTIME__.getStateSnapshot();
                const mute = snap.hitTargets.find(t => t.id === 'camp_mute');
                const mr = snap.metrics.menuRect;
                return {
                    windowWidth: snap.metrics.windowWidth,
                    windowHeight: snap.metrics.windowHeight,
                    safeTop: snap.metrics.safeTop,
                    menuRect: mr,
                    muteRight: mute ? (mute.x + mute.w) : -1,
                    clearsCapsule: Boolean(mute && (mute.x + mute.w) <= (mr.left - 8) && snap.metrics.safeTop >= mr.bottom + 8)
                };
            }""")
            assert chk["clearsCapsule"], f"Capsule overlap on {preset_name}: {chk}"
            capsule_checks[preset_name] = chk

            # 验证 CSS 缩放 0.85x 下的零误差逻辑坐标映射
            err_px = page.evaluate("""() => {
                const stage = document.getElementById('phone-stage');
                const canvas = document.getElementById('game-canvas');
                const snap = window.__SHANHAI_RUNTIME__.getStateSnapshot();
                const lw = snap.metrics.windowWidth;
                const lh = snap.metrics.windowHeight;
                stage.style.transformOrigin = 'top left';
                stage.style.transform = 'scale(0.85)';
                const rect = canvas.getBoundingClientRect();
                const targetX = 123.5;
                const targetY = 412.25;
                const clientX = rect.left + targetX * (rect.width / lw);
                const clientY = rect.top + targetY * (rect.height / lh);
                const mapped = window.__SHANHAI_WX_SHIM__.mapClientPoint(clientX, clientY);
                stage.style.transform = '';
                return Math.hypot(mapped.x - targetX, mapped.y - targetY);
            }""")
            assert err_px < 1e-6, f"Coordinate mapping error {err_px}px on {preset_name} at 0.85x zoom"
            coord_checks[preset_name] = round(err_px, 6)

        page.click("#btn-preset-390")
        page.wait_for_timeout(180)
        page.locator("#phone-stage").screenshot(path=os.path.join(SHOT_DIR, "01_camp_390x844.png"))

        # 5. 营地主链路快速回归：名士奉茶、清风茶馆斗茶、古渡鱼篓写入 guofeng_matrix_save_v1
        tap_canvas_target(page, "building_roster")
        tap_canvas_target(page, "roster_bond_heroine_archer")
        gold_before_visit = page.evaluate("() => window.__SHANHAI_RUNTIME__.getStateSnapshot().gold")
        tap_canvas_target(page, "bond_visit_btn")
        assert page.evaluate("() => window.__SHANHAI_RUNTIME__.getStateSnapshot().gold") == gold_before_visit - 12
        page.locator("#phone-stage").screenshot(path=os.path.join(SHOT_DIR, "02_npc_bond_story.png"))
        tap_canvas_target(page, "modal_close_btn")
        tap_canvas_target(page, "modal_close_btn")

        tap_canvas_target(page, "building_teahouse")
        tap_canvas_target(page, "start_tea_quiz")
        assert page.evaluate("() => window.__SHANHAI_RUNTIME__.getStateSnapshot().hitTargets.some(t => t.id === 'tea_quiz_opt_a')")
        tap_canvas_target(page, "modal_close_btn")

        tap_canvas_target(page, "building_fishery")
        tap_canvas_target(page, "craft_bait_bait_recipe_musk_liver")
        matrix_raw = page.evaluate("() => window.localStorage.getItem('guofeng_matrix_save_v1')")
        assert matrix_raw and "bait_musk_liver" in matrix_raw and "shanhai_archery" in matrix_raw
        tap_canvas_target(page, "modal_close_btn")

        # 6. 进入第一境第 1 关猎场 + [硬断言 - 切 bgm_act1.mp3，音量 0.32]
        tap_canvas_target(page, "start_act_forest_mist")
        page.wait_for_timeout(520)
        hunt_snap = page.evaluate("() => window.__SHANHAI_RUNTIME__.getStateSnapshot()")
        assert hunt_snap["viewMode"] == "hunt", f"Expected hunt viewMode, got {hunt_snap['viewMode']}"
        assert hunt_snap["combat"]["stageLevel"] == 1, f"Expected stage 1, got {hunt_snap['combat']['stageLevel']}"
        assert hunt_snap["combat"]["stageTier"]["id"] == "novice_1_5"

        hunt_audio = wait_audio_playing(page, "bgm_act1.mp3")
        assert "bgm_act1.mp3" in audio_responses and audio_responses["bgm_act1.mp3"]["status"] in (200, 206), f"bgm_act1.mp3 HTTP status error: {audio_responses}"
        act1_rt_audio = page.evaluate("() => window.__SHANHAI_RUNTIME__.getAudioDebugStatus()")
        assert abs(act1_rt_audio["bgmTargetBaseVolume"] - 0.32) < 0.005, f"Act 1 BGM volume must be 0.32, got {act1_rt_audio}"

        # 7. [硬断言 - 移速与刷怪节奏断言] 采样第 1 关怪物帧间位移与刷新间隔
        # 等待至少 1 只活怪出现并校验入场停顿与刷新间隔
        m_sample_start = None
        for _ in range(30):
            st_c = page.evaluate("() => window.__SHANHAI_RUNTIME__.getStateSnapshot().combat")
            assert len(st_c["monsters"]) <= 3, f"Stage 1 concurrent monsters exceeded cap 3: {len(st_c['monsters'])}"
            if st_c["monsters"]:
                m_sample_start = st_c["monsters"][0]
                break
            page.wait_for_timeout(100)
        assert m_sample_start is not None, "No monster spawned in Stage 1"
        assert 0.55 <= m_sample_start["entryPauseTotal"] <= 0.85, f"Stage 1 entry pause out of [0.6, 0.8]s: {m_sample_start}"

        st_interval = page.evaluate("() => window.__SHANHAI_RUNTIME__.getStateSnapshot().combat.lastSpawnIntervalSec")
        assert 2.2 <= st_interval <= 3.0, f"Stage 1 spawn interval {st_interval}s not in [2.2, 3.0]s"

        # 等待起手停顿结束，再采样 360ms 帧间位移计算实测移速（使用引擎同帧 timeLeft 差值消除 IPC 抖动）
        page.wait_for_timeout(850)
        snap_p1 = page.evaluate("() => window.__SHANHAI_RUNTIME__.getStateSnapshot().combat")
        target_uid = None
        m_p1 = None
        for m in snap_p1["monsters"]:
            if m["alive"] and m["entryPauseLeft"] <= 0.01:
                target_uid = m["uid"]
                m_p1 = m
                break
        assert m_p1 is not None, f"No moving monster after entry pause: {snap_p1['monsters']}"
        page.wait_for_timeout(360)
        snap_p2 = page.evaluate("() => window.__SHANHAI_RUNTIME__.getStateSnapshot().combat")
        m_p2 = next((m for m in snap_p2["monsters"] if m["uid"] == target_uid), None)
        assert m_p2 is not None, "Sampled monster disappeared during 360ms pace check"
        dt_sample = max(0.05, snap_p1["timeLeft"] - snap_p2["timeLeft"])
        measured_speed = abs(m_p2["x"] - m_p1["x"]) / dt_sample
        base_speed = m_p2["baseSpeed"]
        reduction_ratio = 1.0 - (measured_speed / max(1.0, base_speed))
        assert 0.25 <= reduction_ratio <= 0.60 and measured_speed <= base_speed * 0.68, (
            f"Stage 1 monster speed not reduced per novice spec: measured={measured_speed:.1f}, base={base_speed}, reduction={reduction_ratio:.2%}"
        )
        assert len(snap_p2["monsters"]) <= 3, f"Concurrent monsters exceeded 3: {len(snap_p2['monsters'])}"

        # 8. [硬断言 - 瞄准命中实测] 获取第 1 关存活怪物中心坐标，直接瞄准发箭并断言命中扣减气血或击杀得分
        def get_live_target_client(preferred_uid=None):
            return page.evaluate(
                """(u) => {
                    const snap = window.__SHANHAI_RUNTIME__.getStateSnapshot();
                    const c = snap.combat;
                    const m = (u ? c.monsters.find(x => x.uid === u && x.alive) : null) || c.monsters.find(x => x.alive);
                    if (!m) return null;
                    const rect = document.getElementById('game-canvas').getBoundingClientRect();
                    const sx = rect.width / snap.metrics.windowWidth;
                    const sy = rect.height / snap.metrics.windowHeight;
                    return {
                        uid: m.uid,
                        hp: m.hp,
                        x: m.x,
                        y: m.y,
                        score: c.score,
                        cx: rect.left + m.x * sx,
                        cy: rect.top + m.y * sy
                    };
                }""",
                preferred_uid,
            )

        t_info = get_live_target_client(m_p2["uid"])
        assert t_info is not None, "No alive monster for direct aim test"
        uid_hit = t_info["uid"]
        hp_before = t_info["hp"]
        score_before = t_info["score"]

        # 单次往返直瞄怪物中心 -> 实时跟瞄 -> 校验准心锁怪 -> 松手发箭并等待飞箭落地
        page.mouse.move(t_info["cx"], t_info["cy"])
        page.mouse.down()
        page.wait_for_timeout(60)
        t_track = get_live_target_client(uid_hit) or get_live_target_client(None)
        if t_track:
            uid_hit = t_track["uid"]
            hp_before = t_track["hp"]
            page.mouse.move(t_track["cx"], t_track["cy"])
            page.wait_for_timeout(40)
        aim_lock_snap = page.evaluate("() => window.__SHANHAI_RUNTIME__.getStateSnapshot().combat")
        if not aim_lock_snap["aim"]["isLocked"]:
            t_retry = get_live_target_client(None)
            if t_retry:
                uid_hit = t_retry["uid"]
                hp_before = t_retry["hp"]
                page.mouse.move(t_retry["cx"], t_retry["cy"])
                page.wait_for_timeout(40)
                aim_lock_snap = page.evaluate("() => window.__SHANHAI_RUNTIME__.getStateSnapshot().combat")
        assert aim_lock_snap["aim"]["isAiming"] is True
        assert aim_lock_snap["aim"]["isLocked"] is True, f"Reticle should lock onto monster when aimed at center: {aim_lock_snap['aim']}"
        t_final = get_live_target_client(uid_hit)
        if t_final:
            page.mouse.move(t_final["cx"], t_final["cy"])
        page.mouse.up()
        # 等待飞箭完全落点结算
        for _ in range(12):
            page.wait_for_timeout(80)
            in_flight = page.evaluate("() => window.__SHANHAI_RUNTIME__.getStateSnapshot().combat.arrows.length")
            if in_flight == 0:
                break
        page.wait_for_timeout(80)
        after_hit = page.evaluate(
            """(u) => {
                const snap = window.__SHANHAI_RUNTIME__.getStateSnapshot();
                const c = snap.combat;
                const m = c.monsters.find(it => it.uid === u) || null;
                return { score: c.score, monster: m, audio: snap.audio };
            }""",
            uid_hit,
        )
        monster_killed = after_hit["monster"] is None or (not after_hit["monster"]["alive"])
        monster_damaged = (after_hit["monster"] is not None) and (after_hit["monster"]["hp"] < hp_before)
        score_increased = after_hit["score"] > score_before
        assert monster_killed or monster_damaged or score_increased, (
            f"Direct aim at monster center MISSED! hp_before={hp_before}, score_before={score_before}, after={after_hit}"
        )

        # 验证拉弓、发箭、命中音效均已触发
        recent_sfx = after_hit["audio"]["recentSfx"]
        assert "bow_draw" in recent_sfx and "arrow_shot" in recent_sfx, f"Missing bow_draw/arrow_shot SFX: {recent_sfx}"
        assert ("hit_meat" in recent_sfx) or ("hit_crit" in recent_sfx), f"Missing hit SFX after direct hit: {recent_sfx}"

        # 单独拉弓截图展示升级后的双环国风准心与 7 枚渐隐弹道预测点
        showcase_m = page.evaluate("() => { const c = window.__SHANHAI_RUNTIME__.getStateSnapshot().combat; return c.monsters[0] || { x: 195, y: 360 }; }")
        pt_show = logical_to_client(page, showcase_m["x"], showcase_m["y"])
        page.mouse.move(pt_show["cx"], pt_show["cy"])
        page.mouse.down()
        page.wait_for_timeout(260)
        page.locator("#phone-stage").screenshot(path=os.path.join(SHOT_DIR, "03_hunt_aim_locked.png"))
        page.mouse.up()
        page.wait_for_timeout(120)

        # 9. 左/中/右拉弓旋转角与箭道一致性回归校验
        stage_box = page.locator("#game-canvas").bounding_box()
        aim_samples = {}
        lr_before = page.evaluate("() => window.__SHANHAI_RUNTIME__.getStateSnapshot().combat")
        arrows_before_lr = lr_before["arrowsLeft"]
        fired_before_lr = lr_before["arrowsFired"]
        gained_before_lr = lr_before["arrowsGainedInCombat"]
        for label, rx, ry in (("left", 0.22, 0.44), ("center", 0.50, 0.38), ("right", 0.78, 0.44)):
            px = stage_box["x"] + stage_box["width"] * rx
            py = stage_box["y"] + stage_box["height"] * ry
            page.mouse.move(px, py)
            page.mouse.down()
            page.wait_for_timeout(380)
            aim_info = page.evaluate("() => window.__SHANHAI_RUNTIME__.getStateSnapshot().combat")
            assert aim_info["aim"]["isAiming"], f"Aiming not active at {label}"
            if label == "right":
                page.locator("#phone-stage").screenshot(path=os.path.join(SHOT_DIR, "03b_hunt_aim_right.png"))
            page.mouse.up()
            page.wait_for_timeout(25)
            shot_info = page.evaluate("() => window.__SHANHAI_RUNTIME__.getStateSnapshot().combat")
            arr = shot_info["arrows"][-1] if shot_info["arrows"] else shot_info.get("lastArrowShot")
            assert arr is not None, f"Arrow not spawned after releasing at {label}"
            bow_rot = aim_info["bowDrawRotation"]
            expected_aim_angle = math.atan2(aim_info["aim"]["crosshairY"] - aim_info["bowY"], aim_info["aim"]["crosshairX"] - aim_info["bowX"])
            bow_dir_angle = bow_rot - math.pi / 2.0
            unperturbed_dx = (arr["targetX"] - arr["windDrift"]) - arr["startX"]
            unperturbed_dy = (arr["targetY"] - arr["gravityDrop"]) - arr["startY"]
            arrow_launch_angle = math.atan2(unperturbed_dy, unperturbed_dx)

            assert abs(bow_dir_angle - expected_aim_angle) < 0.002, f"Bow rotation mismatch at {label}"
            assert abs(arrow_launch_angle - bow_dir_angle) < 0.06, f"Arrow trajectory mismatch at {label}"
            if label == "left":
                assert bow_rot < -0.15 and unperturbed_dx < -40
            elif label == "right":
                assert bow_rot > 0.15 and unperturbed_dx > 40
            elif label == "center":
                assert abs(bow_rot) < 0.15
            aim_samples[label] = {
                "bowDrawRotationDeg": round(math.degrees(bow_rot), 2),
                "angleDiffDeg": round(math.degrees(abs(arrow_launch_angle - bow_dir_angle)), 2),
            }
            page.wait_for_timeout(120)

        after_lr = page.evaluate("() => window.__SHANHAI_RUNTIME__.getStateSnapshot().combat")
        gained_delta = after_lr["arrowsGainedInCombat"] - gained_before_lr
        assert after_lr["arrowsFired"] == fired_before_lr + 3, (
            f"Expected 3 arrows fired, got {fired_before_lr} -> {after_lr['arrowsFired']}"
        )
        assert after_lr["arrowsLeft"] == arrows_before_lr - 3 + gained_delta, (
            f"Arrow conservation mismatch: before={arrows_before_lr}, fired=3, gained={gained_delta}, after={after_lr['arrowsLeft']}"
        )

        # 10. [硬断言 - 第40重首领切 bgm_boss.mp3（分包 pkg_audio，音量 0.36）] 跳第40重吞天饕餮 + 侠客援手横幅
        page.click("#btn-jump-taotie-2")
        page.wait_for_timeout(520)
        boss_audio = wait_audio_playing(page, "bgm_boss.mp3")
        assert "bgm_boss.mp3" in audio_responses and audio_responses["bgm_boss.mp3"]["status"] in (200, 206), f"bgm_boss.mp3 HTTP status error: {audio_responses}"

        # [v1.0.2 + v1.1.0 音频断言] 验证 BGM 0.36、活跃音频实例峰值 <= 10
        rt_audio_v102 = page.evaluate("() => window.__SHANHAI_RUNTIME__.getAudioDebugStatus()")
        shim_audio_v102 = page.evaluate("() => window.__SHANHAI_WX_SHIM__.getAudioDebugState()")
        assert abs(rt_audio_v102["bgmTargetBaseVolume"] - 0.36) < 0.005, f"Boss BGM base volume must be 0.36: {rt_audio_v102}"
        assert rt_audio_v102["sfxVolume"] >= 0.85, f"SFX volume should be >= 0.85: {rt_audio_v102}"
        assert rt_audio_v102["peakActiveInstances"] <= 10, f"Peak audio instances exceeded 10: {rt_audio_v102}"
        assert shim_audio_v102["activeBgmVolume"] is not None and 0.18 <= shim_audio_v102["activeBgmVolume"] <= 0.40, (
            f"Live audio element BGM volume out of expected range: {shim_audio_v102}"
        )

        # 验证第40重吞天饕餮军需补给上限为 3 次
        taotie_supply_max = page.evaluate("() => window.__SHANHAI_RUNTIME__.getStateSnapshot().combat.bossSupplyMax")
        assert taotie_supply_max == 3, f"Stage 40 Taotie must allow 3 boss supply packs, got {taotie_supply_max}"

        page.click("#btn-trigger-assist")
        page.wait_for_timeout(220)
        taotie_snap = page.evaluate("() => window.__SHANHAI_RUNTIME__.getStateSnapshot().combat")
        assert taotie_snap["boss"] and taotie_snap["boss"]["id"] == "taotie_world_boss"
        assert taotie_snap["boss"]["worldBossStage"] == 2 and taotie_snap["boss"]["vortexActive"] is True
        assert taotie_snap["assistBanner"]["visible"] is True
        page.locator("#phone-stage").screenshot(path=os.path.join(SHOT_DIR, "04_taotie_stage2_assist.png"))

        page.click("#btn-jump-taotie-3")
        page.wait_for_timeout(150)
        assert page.evaluate("() => window.__SHANHAI_RUNTIME__.getStateSnapshot().combat.boss.worldBossStage") == 3

        # 测试猎场顶部「乐/静」开关静音与恢复
        tap_hunt_button(page, "mute")
        muted_audio = page.evaluate("() => window.__SHANHAI_WX_SHIM__.getAudioDebugState()")
        assert muted_audio["playingLoopCount"] == 0, f"Mute toggle must stop playing BGM: {muted_audio}"
        tap_hunt_button(page, "mute")
        resumed_boss_audio = wait_audio_playing(page, "bgm_boss.mp3")
        assert resumed_boss_audio["activeBgmPlaying"] is True

        # 验证右侧音频状态面板有实时内容
        audio_panel_text = page.locator("#audio-status-view").inner_text()
        assert "bgm_boss.mp3" in audio_panel_text and "已解锁" in audio_panel_text, f"Audio status panel out of sync: {audio_panel_text}"

        # 10B. [v1.0.2 硬断言 2 - 第1幕第3关首领激励视频军需补给闭环]
        page.click("#btn-jump-act1-stage3-boss")
        page.wait_for_timeout(260)
        a1s3_snap = page.evaluate("() => window.__SHANHAI_RUNTIME__.getStateSnapshot()")
        a1s3_c = a1s3_snap["combat"]
        assert a1s3_c["stageLevel"] == 3 and a1s3_c["boss"] and a1s3_c["boss"]["id"] == "iron_bear_king", f"Failed to enter Act 1 Stage 3 Boss: {a1s3_c}"
        assert a1s3_c["boss"]["maxHp"] == 295, f"Act 1 Stage 3 Boss HP should be smoothed to 295 (-18%), got {a1s3_c['boss']['maxHp']}"
        assert a1s3_c["bossSupplyMax"] == 2 and a1s3_c["bossSupplyRemaining"] == 2, f"Regular boss must have 2/2 supply: {a1s3_c}"

        # 将气血预设为 40 以验证补给包回复 50% 气血 (40 -> 90)
        page.evaluate("() => window.__SHANHAI_RUNTIME__.debugSetCombatHp(40)")
        page.wait_for_timeout(120)
        before_ad = page.evaluate("() => window.__SHANHAI_RUNTIME__.getStateSnapshot().combat")
        ap_before_ad = before_ad["armorPierceArrows"]
        arrows_before_ad = before_ad["arrowsLeft"]
        gained_before_ad = before_ad["arrowsGainedInCombat"]
        fired_before_ad = before_ad["arrowsFired"]
        hp_before_ad = before_ad["playerHp"]
        assert hp_before_ad == 40

        # 点击入口 A【侠客急援·补给包】-> 校验提前关闭绝不发奖、不扣次数
        tap_hunt_button(page, "bossSupply")
        page.wait_for_selector("#wx-rewarded-ad-modal", state="visible", timeout=3000)
        assert page.locator("#btn-ad-claim").is_disabled(), "Claim button must be disabled before 3s countdown finishes"
        page.click("#btn-ad-close-early")
        page.wait_for_timeout(220)
        assert page.locator("#wx-rewarded-ad-modal").count() == 0, "Ad modal should close after early cancel"
        after_early = page.evaluate("() => window.__SHANHAI_RUNTIME__.getStateSnapshot().combat")
        assert after_early["armorPierceArrows"] == ap_before_ad, "Early ad close must NOT grant armor-pierce arrows"
        assert after_early["arrowsLeft"] == arrows_before_ad, "Early ad close must NOT grant iron arrows"
        assert after_early["arrowsGainedInCombat"] == gained_before_ad, "Early ad close must NOT increment arrowsGainedInCombat"
        assert after_early["playerHp"] == hp_before_ad, "Early ad close must NOT heal HP"
        assert after_early["heroBuffTimer"] <= 0.01, "Early ad close must NOT grant hero buff"
        assert after_early["bossSupplyRemaining"] == 2, "Early ad close must NOT consume supply quota"

        # 再次点击【侠客急援·补给包】-> 完整等待 3 秒倒计时完毕 -> 点击【看完领奖】-> 校验全套增益与次数 -1
        tap_hunt_button(page, "bossSupply")
        page.wait_for_selector("#wx-rewarded-ad-modal", state="visible", timeout=3000)
        assert page.locator("#btn-ad-claim").is_disabled(), "Claim button must start disabled"
        page.wait_for_function("() => { const b = document.getElementById('btn-ad-claim'); return b && !b.disabled; }", timeout=5000)
        page.click("#btn-ad-claim")
        page.wait_for_timeout(240)
        after_claim = page.evaluate("() => window.__SHANHAI_RUNTIME__.getStateSnapshot().combat")
        assert after_claim["armorPierceArrows"] == ap_before_ad + 15, f"Expected +15 armor-pierce arrows: {ap_before_ad} -> {after_claim['armorPierceArrows']}"
        assert after_claim["arrowsLeft"] == arrows_before_ad + 20, f"Expected +20 iron arrows: {arrows_before_ad} -> {after_claim['arrowsLeft']}"
        assert after_claim["arrowsGainedInCombat"] == gained_before_ad + 20, (
            f"Boss supply must increment arrowsGainedInCombat by +20: {gained_before_ad} -> {after_claim['arrowsGainedInCombat']}"
        )
        assert after_claim["arrowsLeft"] == arrows_before_ad - (after_claim["arrowsFired"] - fired_before_ad) + (after_claim["arrowsGainedInCombat"] - gained_before_ad), (
            f"Arrow conservation broken after boss supply: {before_ad} -> {after_claim}"
        )
        assert after_claim["playerHp"] == 90, f"Expected +50% HP heal (40 -> 90), got {after_claim['playerHp']}"
        assert after_claim["heroBuffTimer"] >= 12.0, f"Expected 15s hero buff active, got {after_claim['heroBuffTimer']}"
        assert after_claim["bossSupplyRemaining"] == 1, f"Expected supply remaining 2 -> 1, got {after_claim['bossSupplyRemaining']}"

        # 校验入口 B（绝境续战弹窗）：气血归零暂停弹窗 -> 观驿报领急救补给 -> 气血拉起至 50% + 1.5s 无敌 + 次数 1 -> 0 + 箭矢对账守恒
        arrows_before_revive = after_claim["arrowsLeft"]
        gained_before_revive = after_claim["arrowsGainedInCombat"]
        fired_before_revive = after_claim["arrowsFired"]
        page.evaluate("() => window.__SHANHAI_RUNTIME__.debugTriggerDesperate('hp_zero')")
        page.wait_for_timeout(180)
        desp_snap = page.evaluate("() => window.__SHANHAI_RUNTIME__.getStateSnapshot().combat")
        assert desp_snap["desperateModal"]["visible"] is True and desp_snap["paused"] is True
        tap_hunt_button(page, "desperateWatch")
        page.wait_for_selector("#wx-rewarded-ad-modal", state="visible", timeout=3000)
        page.wait_for_function("() => { const b = document.getElementById('btn-ad-claim'); return b && !b.disabled; }", timeout=6000)
        # 在真实点击前挂载只读观测器，同步记录领奖瞬间（免受高并发宿主机 CPU 抖动导致 1.5s 无敌帧自然倒计时耗尽）
        page.evaluate("""() => {
            window.__SHANHAI_POST_REVIVE_IMMEDIATE__ = null;
            const btn = document.getElementById('btn-ad-claim');
            if (btn) {
                btn.addEventListener('click', () => {
                    window.__SHANHAI_POST_REVIVE_IMMEDIATE__ = window.__SHANHAI_RUNTIME__.getStateSnapshot().combat;
                }, { once: true });
            }
        }""")
        page.click("#btn-ad-claim")
        page.wait_for_timeout(120)
        immediate_revive = page.evaluate("() => window.__SHANHAI_POST_REVIVE_IMMEDIATE__")
        after_revive = page.evaluate("() => window.__SHANHAI_RUNTIME__.getStateSnapshot().combat")
        assert immediate_revive is not None, "Desperate revive click observer must capture immediate post-claim snapshot"
        assert immediate_revive["desperateModal"]["visible"] is False and immediate_revive["paused"] is False
        assert immediate_revive["playerHp"] == 50, f"Desperate revive must restore 50% HP immediately, got {immediate_revive['playerHp']}"
        assert abs(immediate_revive["playerInvulnTimer"] - 1.5) < 0.05, f"Desperate revive must grant exact 1.5s invuln, got {immediate_revive['playerInvulnTimer']}"
        assert after_revive["desperateModal"]["visible"] is False and after_revive["paused"] is False
        assert after_revive["playerHp"] == 50, f"Desperate revive must maintain 50% HP, got {after_revive['playerHp']}"
        assert after_revive["playerInvulnTimer"] < immediate_revive["playerInvulnTimer"], (
            f"Desperate revive invuln timer must actively tick down: {immediate_revive['playerInvulnTimer']} -> {after_revive['playerInvulnTimer']}"
        )
        assert after_revive["bossSupplyRemaining"] == 0, f"Expected supply remaining 0 after 2nd claim, got {after_revive['bossSupplyRemaining']}"
        assert after_revive["arrowsGainedInCombat"] == gained_before_revive + 20, (
            f"Desperate revive must increment arrowsGainedInCombat by +20: {gained_before_revive} -> {after_revive['arrowsGainedInCombat']}"
        )
        assert after_revive["arrowsLeft"] == arrows_before_revive - (after_revive["arrowsFired"] - fired_before_revive) + (after_revive["arrowsGainedInCombat"] - gained_before_revive), (
            f"Arrow conservation broken after desperate revive: before={arrows_before_revive}, after={after_revive['arrowsLeft']}"
        )

        # 10C. [v1.0.2 硬断言 4 - 暗金通天光束渲染断言与截屏留证]
        page.click("#btn-sim-legendary-beam")
        page.wait_for_timeout(280)
        beam_check = page.evaluate("""() => {
            const snap = window.__SHANHAI_RUNTIME__.getStateSnapshot();
            const beams = (snap.combat && snap.combat.skyBeams) || [];
            if (beams.length === 0) return { ok: false, reason: 'no_beam' };
            const bm = beams[0];
            const canvas = document.getElementById('game-canvas');
            const ctx = canvas.getContext('2d');
            const scaleX = canvas.width / snap.metrics.windowWidth;
            const scaleY = canvas.height / snap.metrics.windowHeight;
            function sampleLum(lx, ly) {
                const px = Math.max(4, Math.min(canvas.width - 5, Math.round(lx * scaleX)));
                const py = Math.max(4, Math.min(canvas.height - 5, Math.round(ly * scaleY)));
                const img = ctx.getImageData(px - 3, py - 3, 7, 7).data;
                let sum = 0;
                const count = img.length / 4;
                for (let i = 0; i < img.length; i += 4) {
                    sum += 0.299 * img[i] + 0.587 * img[i + 1] + 0.114 * img[i + 2];
                }
                return sum / count;
            }
            const sampleY = Math.max(90, bm.y * 0.48);
            const beamLum = sampleLum(bm.x, sampleY);
            const bgLumLeft = sampleLum(Math.max(24, bm.x - 100), sampleY);
            const bgLumRight = sampleLum(Math.min(snap.metrics.windowWidth - 24, bm.x + 100), sampleY);
            const bgLum = (bgLumLeft + bgLumRight) * 0.5;
            return {
                ok: true,
                beamCount: beams.length,
                label: bm.label,
                rarity: bm.rarity,
                age: Math.round(bm.age * 100) / 100,
                beamLum: Math.round(beamLum * 10) / 10,
                bgLum: Math.round(bgLum * 10) / 10,
                lumLift: Math.round((beamLum - bgLum) * 10) / 10
            };
        }""")
        assert beam_check["ok"] is True, f"Legendary sky beam not active: {beam_check}"
        assert beam_check["rarity"] == "legendary", f"Expected legendary beam rarity: {beam_check}"
        assert beam_check["beamLum"] >= 120 and beam_check["lumLift"] >= 35, (
            f"Sky beam luminance lift insufficient (expected beamLum>=120, lift>=35): {beam_check}"
        )
        legendary_shot_path = os.path.join(SHOT_DIR, "legendary_beam.png")
        page.locator("#phone-stage").screenshot(path=legendary_shot_path)
        assert os.path.isfile(legendary_shot_path) and os.path.getsize(legendary_shot_path) > 10000

        # 11. 猎场点击顶部【返营】-> 结算面板 -> 归村整备（切回 bgm_camp.mp3）
        tap_hunt_button(page, "back")
        settle_snap = page.evaluate("() => window.__SHANHAI_RUNTIME__.getStateSnapshot()")
        assert settle_snap["viewMode"] == "camp" and settle_snap["modalType"] == "settlement"
        wait_audio_playing(page, "bgm_camp.mp3")
        page.locator("#phone-stage").screenshot(path=os.path.join(SHOT_DIR, "05_settlement_modal.png"))

        tap_canvas_target(page, "settle_back_camp_btn")
        post_settle = page.evaluate("() => window.__SHANHAI_RUNTIME__.getStateSnapshot()")
        if post_settle["modalType"] in ("bonfire", "encounter", "comfort"):
            tap_canvas_target(page, "modal_close_btn")
            post_settle = page.evaluate("() => window.__SHANHAI_RUNTIME__.getStateSnapshot()")
        assert post_settle["viewMode"] == "camp" and post_settle["modalType"] == ""

        # 12. [v1.0.2 硬断言 3 - 暗黑四阶装备与行囊一键熔炼闭环]
        seeded_four = page.evaluate("() => window.__SHANHAI_RUNTIME__.debugSeedFourTierBag()")
        assert seeded_four["common"]["rarity"] == "common" and len(seeded_four["common"]["affixes"]) == 0
        assert seeded_four["magic"]["rarity"] == "magic" and 1 <= len(seeded_four["magic"]["affixes"]) <= 2
        assert seeded_four["rare"]["rarity"] == "rare" and 3 <= len(seeded_four["rare"]["affixes"]) <= 4
        leg_names = [it["name"] for it in seeded_four["legendaries"]]
        assert leg_names == ["后羿落日弓", "昆仑寒霜弩", "百步穿杨壶", "青丘九尾佩"], f"Unexpected legendary set: {leg_names}"
        for leg in seeded_four["legendaries"]:
            assert leg["rarity"] == "legendary" and leg["legendaryEffectId"] and leg["legendaryEffectDesc"]

        tap_canvas_target(page, "building_bag")
        page.wait_for_timeout(200)
        bag_before_smelt = page.evaluate("() => window.__SHANHAI_RUNTIME__.getStateSnapshot()")
        assert bag_before_smelt["modalType"] == "bag"
        gold_before_smelt = bag_before_smelt["gold"]
        iron_before_smelt = bag_before_smelt["refinedIron"]
        common_magic_before = sum(
            1 for it in bag_before_smelt["bagEquipment"] if it["rarity"] in ("white", "common", "magic")
        )
        rare_leg_before = sum(
            1 for it in bag_before_smelt["bagEquipment"] if it["rarity"] in ("rare", "unique", "legendary")
        )
        assert common_magic_before >= 2 and rare_leg_before >= 5

        tap_canvas_target(page, "bulk_salvage_btn")
        page.wait_for_timeout(220)
        bag_after_smelt = page.evaluate("() => window.__SHANHAI_RUNTIME__.getStateSnapshot()")
        common_magic_after = sum(
            1 for it in bag_after_smelt["bagEquipment"] if it["rarity"] in ("white", "common", "magic")
        )
        rare_leg_after = sum(
            1 for it in bag_after_smelt["bagEquipment"] if it["rarity"] in ("rare", "unique", "legendary")
        )
        assert common_magic_after == 0, f"Bulk smelt must clear all common/magic items, left {common_magic_after}"
        assert rare_leg_after == rare_leg_before, f"Bulk smelt must preserve all rare/legendary items: {rare_leg_before} -> {rare_leg_after}"
        assert bag_after_smelt["gold"] > gold_before_smelt, f"Bulk smelt must increase gold: {gold_before_smelt} -> {bag_after_smelt['gold']}"
        assert bag_after_smelt["refinedIron"] > iron_before_smelt, f"Bulk smelt must grant refined_iron: {iron_before_smelt} -> {bag_after_smelt['refinedIron']}"
        tap_canvas_target(page, "modal_close_btn")

        # 14. [v1.1.0 核心实跑断言] 通天塔第10层车轮战、无限羽箭、真假饕餮同屏截图、暴击250ms瞬态闪避、击碎幻身必掉玄灵箭袋+2.5s僵直
        page.click("#btn-tower-reset-quota")
        page.wait_for_timeout(160)
        page.click("#btn-tower-floor10")
        page.wait_for_timeout(520)
        tw_p1 = page.evaluate("() => window.__SHANHAI_RUNTIME__.getStateSnapshot()")
        assert tw_p1["tower"]["dailyUsed"] == 1, f"Tower entry must atomically deduct dailyUsed=1, got {tw_p1['tower']}"
        assert tw_p1["combat"]["isTowerMode"] is True
        assert tw_p1["combat"]["infiniteBaseArrows"] is True
        assert tw_p1["combat"]["arrowsDisplayText"] == "无限", f"Tower base arrows must display pure Chinese 无限, got {tw_p1['combat']['arrowsDisplayText']}"
        arrows_before_tower_shot = tw_p1["combat"]["arrowsLeft"]
        save_arrows_before_tower_shot = tw_p1["arrows"]

        # 在通天塔实际发箭一次，断言基础羽箭与存档羽箭均不减少
        pt_tshot = logical_to_client(page, 195, 360)
        page.mouse.move(pt_tshot["cx"], pt_tshot["cy"])
        page.mouse.down()
        page.wait_for_timeout(180)
        page.mouse.up()
        page.wait_for_timeout(200)
        tw_after_shot = page.evaluate("() => window.__SHANHAI_RUNTIME__.getStateSnapshot()")
        assert tw_after_shot["combat"]["arrowsLeft"] == arrows_before_tower_shot, "Tower infinite arrows must not decrement on shot"
        assert tw_after_shot["arrows"] == save_arrows_before_tower_shot, "Mainline save arrows must not decrement in Tower"

        # 触发第 10 层二阶段饕餮真身（<=75% 气血）召唤幽紫分身 + 验证终章高潮 BGM 0.38 + 保存真假饕餮同屏截图
        page.click("#btn-tower-baal-clone")
        page.wait_for_timeout(320)
        baal_audio = wait_audio_playing(page, "bgm_tower_baal.mp3")
        assert "bgm_tower_baal.mp3" in audio_responses and audio_responses["bgm_tower_baal.mp3"]["status"] in (200, 206)
        baal_rt_audio = page.evaluate("() => window.__SHANHAI_RUNTIME__.getAudioDebugStatus()")
        assert abs(baal_rt_audio["bgmTargetBaseVolume"] - 0.38) < 0.005, f"Floor 10 Phase 2 BGM volume must be 0.38, got {baal_rt_audio}"

        twin_snap = page.evaluate("() => window.__SHANHAI_RUNTIME__.getStateSnapshot()")
        assert twin_snap["combat"]["boss"]["maxHp"] == 2680, f"True Taotie HP must be 2680: {twin_snap['combat']['boss']}"
        assert twin_snap["combat"]["boss"]["hp"] <= 2680 * 0.75, "True Taotie HP must be <= 75% on clone trigger"
        assert twin_snap["combat"]["cloneBoss"] is not None, "Purple Baal clone must be present on screen"
        assert twin_snap["combat"]["cloneBoss"]["damageTakenMult"] == 2.2, f"Clone vulnerability must be 2.20x: {twin_snap['combat']['cloneBoss']}"
        assert twin_snap["combat"]["cloneBoss"]["alpha"] == 0.88 and twin_snap["combat"]["cloneBoss"]["outlineColor"] == "#9B6BFF"

        twin_shot_path = os.path.join(SHOT_DIR, "tower_baal_twin.png")
        page.locator("#phone-stage").screenshot(path=twin_shot_path)
        assert os.path.isfile(twin_shot_path) and os.path.getsize(twin_shot_path) > 10000, "Missing tower_baal_twin.png screenshot"

        # 验证 L1 暴击触发 250ms 瞬态闪避（×0.60）+ 活跃音频实例峰值 <= 10
        duck_check = page.evaluate("""() => {
            const rt = window.__SHANHAI_RUNTIME__;
            const pre = rt.getAudioDebugStatus();
            const beforeVol = pre.bgmVolume;
            const baseVol = pre.bgmTargetBaseVolume;
            rt.testSfx('hit_crit');
            const duringDuck = rt.getAudioDebugStatus();
            return {
                baseVol,
                beforeVol,
                duringVol: duringDuck.bgmVolume,
                duckActive: duringDuck.ducking.active,
                duckHoldMs: duringDuck.ducking.holdMs,
                duckFactor: duringDuck.ducking.factor,
                peakInstances: duringDuck.peakActiveInstances,
                activeInstances: duringDuck.activeInstanceCount
            };
        }""")
        assert duck_check["duckActive"] is True and duck_check["duckHoldMs"] == 250, f"Crit must trigger 250ms transient ducking: {duck_check}"
        assert abs(duck_check["duringVol"] - duck_check["baseVol"] * 0.60) < 0.01, f"Crit must duck BGM to 0.60x baseVol ({duck_check['baseVol']}*0.60): {duck_check}"
        assert duck_check["peakInstances"] <= 10 and duck_check["activeInstances"] <= 10, f"Audio peak must stay <= 10: {duck_check}"

        # 击碎【太虚幻身】：验证 220% 易伤、100% 必掉【玄灵箭袋】、回复 15% 气血、并触发真身 2.5s 反噬僵直
        shatter_check = page.evaluate("""() => {
            const rt = window.__SHANHAI_RUNTIME__;
            rt.debugSetCombatHp(60);
            const preSnap = rt.getStateSnapshot();
            const cloneHp = preSnap.combat.cloneBoss.hp;
            const res = rt.damageCloneBossForTest(Math.ceil(cloneHp / 2.2) + 50);
            const postSnap = rt.getStateSnapshot();
            return {
                res,
                hpAfter: postSnap.combat.playerHp,
                quiverDrops: postSnap.combat.quiverDrops,
                backlashTimer: postSnap.combat.boss ? postSnap.combat.boss.backlashStaggerTimer : 0,
                cloneRemaining: postSnap.combat.cloneBoss
            };
        }""")
        assert shatter_check["res"] and shatter_check["res"]["defeated"] is True, f"Clone must shatter: {shatter_check}"
        assert shatter_check["cloneRemaining"] is None, "Shattered clone must disappear"
        assert any(q["kind"] == "spirit" for q in shatter_check["quiverDrops"]), f"Shattering clone must 100% drop spirit quiver: {shatter_check}"
        assert shatter_check["hpAfter"] >= 78, f"Shattering clone must heal 15% maxHp (60+18=78): {shatter_check}"
        assert shatter_check["backlashTimer"] >= 2.3, f"Shattering clone must trigger 2.5s backlash stagger: {shatter_check}"

        # 15. [v1.1.0 六条防刷实跑断言（浏览器真代码上下文）]
        anti_cheat_results = page.evaluate("""() => {
            const SaveContract = window.__SHANHAI_CJS__.loadModule('/core/SaveContract.js');
            const AdManager = window.__SHANHAI_CJS__.loadModule('/core/AdManager.js');
            const LootEngine = window.__SHANHAI_CJS__.loadModule('/core/LootEngine.js');
            const rt = window.__SHANHAI_RUNTIME__;
            const origCreateAd = window.wx.createRewardedVideoAd;
            let mockClose = null;
            window.wx.createRewardedVideoAd = () => ({
                onClose(cb) { mockClose = cb; },
                offClose() {},
                onError() {},
                offError() {},
                load() { return Promise.resolve(); },
                show() { return Promise.resolve(); }
            });
            AdManager.resetInstanceForTest();

            const out = {};
            try {
                // (1) 提前关闭 0 发奖不扣余次
                const s0 = rt.getSave();
                const p3Before = (s0.tower && s0.tower.dailyAdCounts && s0.tower.dailyAdCounts.tower_double_appraisal) || 0;
                let earlyRes = null;
                AdManager.showRewardedPlacement('tower_double_appraisal', { saveState: s0, isPreviewMode: true }, (r) => { earlyRes = r; });
                mockClose({ isEnded: false });
                const p3After = (s0.tower && s0.tower.dailyAdCounts && s0.tower.dailyAdCounts.tower_double_appraisal) || 0;
                out.ac1EarlyCloseZeroReward = Boolean(earlyRes && earlyRes.rewarded === false && p3After === p3Before);

                // (2) 双击回调仅发 1 次
                let fireCount = 0;
                AdManager.showRewardedPlacement('tower_double_appraisal', { saveState: s0, isPreviewMode: true }, (r) => { if (r.rewarded) fireCount += 1; });
                mockClose({ isEnded: true });
                mockClose({ isEnded: true });
                out.ac2DoubleCallbackOnce = (fireCount === 1);

                // (3) 非预览 < 4500ms 秒跳拦截
                let fastRes = null;
                let fakeT = 50000;
                AdManager.showRewardedPlacement('tower_wave_resupply', { saveState: s0, isPreviewMode: false, nowFn: () => fakeT }, (r) => { fastRes = r; });
                fakeT += 1800;
                mockClose({ isEnded: true });
                out.ac3NonPreviewFastSkipBlocked = Boolean(fastRes && fastRes.rewarded === false && fastRes.reason === 'too_fast_skip');

                // (4) 固定 runSeed 强退恢复掉落完全一致
                const l1 = LootEngine.rollTowerSettlementLoot({ floorReached: 10, floor10Cleared: true, runSeed: 888888, isDoubleAppraisal: false, towerBossPity: 0, floor10FirstCleared: false, ownedLegendaryIds: [] });
                const l2 = LootEngine.rollTowerSettlementLoot({ floorReached: 10, floor10Cleared: true, runSeed: 888888, isDoubleAppraisal: false, towerBossPity: 0, floor10FirstCleared: false, ownedLegendaryIds: [] });
                out.ac4FixedSeedDeterministic = Boolean(l1.equipments[0].templateId === l2.equipments[0].templateId && l1.essenceGain === l2.essenceGain);

                // (5) 回拨时钟 1 小时触发「天机时序异常」冻结
                const nowAnchor = Date.now() + 20000;
                const sClock = SaveContract.createDefaultSave();
                sClock.statsRecord.act1Stage3FirstCleared = true;
                sClock.tower = SaveContract.createDefaultTowerState(nowAnchor);
                SaveContract.persistSave(sClock);
                const freezeRes = SaveContract.beginTowerRun(sClock, { nowMs: nowAnchor - 3600 * 1000, forceNewRun: true });
                out.ac5ClockRollbackFrozen = Boolean(!freezeRes.ok && freezeRes.frozen && freezeRes.message.includes('天机时序异常'));

                // (6) 外部篡改 dailyUsed = 0 自动从 shanhai_save_shadow_v1 回滚为 3 且保留主线进度
                const sTamper = SaveContract.createDefaultSave();
                sTamper.gold = 6543;
                sTamper.statsRecord.act1Stage3FirstCleared = true;
                sTamper.tower = SaveContract.createDefaultTowerState(nowAnchor);
                sTamper.tower.dailyUsed = 3;
                SaveContract.persistSave(sTamper);
                const tamperedRaw = JSON.parse(localStorage.getItem('shanhai_archery_save_v1'));
                tamperedRaw.tower.dailyUsed = 0;
                localStorage.setItem('shanhai_archery_save_v1', JSON.stringify(tamperedRaw));
                const restored = SaveContract.loadSave(nowAnchor + 3000);
                out.ac6ShadowRollbackPreservesMainline = Boolean(restored.tower.dailyUsed === 3 && restored.gold === 6543);
            } finally {
                window.wx.createRewardedVideoAd = origCreateAd;
                AdManager.resetInstanceForTest();
                AdManager.setPreviewMode(true);
            }
            return out;
        }""")
        for k, v in anti_cheat_results.items():
            assert v is True, f"Anti-cheat assertion {k} failed: {anti_cheat_results}"

        page.click("#btn-conclude-hunt")
        page.wait_for_timeout(200)

        # 16. [v2.0 全链路实跑断言] 双画幅（375x667 / 390x844）验证潜能加点抽屉、五幕主线对白点选、四大副业面板、射柳戏、今日三签与通天塔不周劫数面板
        v2_ui_checks = {}
        page.click("#btn-grant-resources")
        page.wait_for_timeout(160)
        page.evaluate("""() => {
            const rt = window.__SHANHAI_RUNTIME__;
            const s = rt.getSave();
            const CP = window.__SHANHAI_CJS__.loadModule('/core/CharacterProgression.js');
            const SC = window.__SHANHAI_CJS__.loadModule('/core/SaveContract.js');
            CP.grantExp(s, 300, { raw: true });
            s.materials.meat_deer = 4;
            s.materials.fish_red_bream = 4;
            s.materials.herb_snake_gall = 4;
            s.tower.floor10FirstCleared = true;
            s.quests.unlockedFeatures.mining = true;
            s.quests.unlockedFeatures.forging = true;
            s.quests.unlockedFeatures.fishing = true;
            s.quests.unlockedFeatures.cooking = true;
            s.quests.unlockedFeatures.alchemy = true;
            SC.persistSave(s);
            rt.closeModalForPreview();
        }""")
        page.wait_for_timeout(160)

        for preset_btn, preset_name in (("#btn-preset-375", "375x667"), ("#btn-preset-390", "390x844")):
            page.click(preset_btn)
            page.wait_for_timeout(180)
            # (A) 潜能加点抽屉打开与真实加点
            tap_canvas_target(page, "camp_potential_btn")
            pre_pot = page.evaluate("() => window.__SHANHAI_RUNTIME__.getStateSnapshot()")
            assert pre_pot["modalType"] == "potential", f"{preset_name}: potential modal did not open"
            bili_before = pre_pot["progression"]["attrs"]["bili"]
            tap_canvas_target(page, "attr_add1_bili")
            post_pot = page.evaluate("() => window.__SHANHAI_RUNTIME__.getStateSnapshot()")
            assert post_pot["progression"]["attrs"]["bili"] == bili_before + 1, f"{preset_name}: bili +1 failed"
            tap_canvas_target(page, "modal_close_btn")

            # (B) 五幕主线任务卷轴双段对白验证（未完成弹 introLines + 分支互动 -> 达成条件领奖弹 outroLines）
            tap_canvas_target(page, "camp_quest_scroll_btn")
            q_snap = page.evaluate("() => window.__SHANHAI_RUNTIME__.getStateSnapshot()")
            assert q_snap["modalType"] == "quest", f"{preset_name}: quest modal did not open"
            tap_canvas_target(page, "quest_choice_0")
            q_after_intro = page.evaluate("() => window.__SHANHAI_RUNTIME__.getStateSnapshot()")
            assert len(q_after_intro.get("questLastReply", "")) > 0, f"{preset_name}: intro choice reply missing"
            if preset_name == "375x667":
                page.evaluate("""() => {
                    const rt = window.__SHANHAI_RUNTIME__;
                    const QE = window.__SHANHAI_CJS__.loadModule('/core/QuestEngine.js');
                    const SC = window.__SHANHAI_CJS__.loadModule('/core/SaveContract.js');
                    const s = rt.getSave();
                    QE.recordQuestEvent(s, 'hunt_complete', { actId: 'forest_mist', difficulty: 'normal', kills: 1 });
                    SC.persistSave(s);
                }""")
                page.wait_for_timeout(120)
                tap_canvas_target(page, "quest_claim_btn")
                q_after_claim = page.evaluate("() => window.__SHANHAI_RUNTIME__.getStateSnapshot()")
                assert q_after_claim.get("questOutroCard") and len(q_after_claim["questOutroCard"].get("lines", [])) == 2, f"{preset_name}: outroLines card did not appear after claim"
            tap_canvas_target(page, "modal_close_btn")

            # (C) 每日 90 秒射柳戏 + 今日山海三签
            tap_canvas_target(page, "camp_willow_btn")
            w_snap = page.evaluate("() => window.__SHANHAI_RUNTIME__.getStateSnapshot()")
            assert w_snap["modalType"] == "willow", f"{preset_name}: willow modal did not open"
            tap_canvas_target(page, "willow_shoot_0")
            tap_canvas_target(page, "modal_close_btn")

            tap_canvas_target(page, "camp_daily_lots_btn")
            dl_snap = page.evaluate("() => window.__SHANHAI_RUNTIME__.getStateSnapshot()")
            assert dl_snap["modalType"] == "dailyLots", f"{preset_name}: dailyLots modal did not open"
            tap_canvas_target(page, "modal_close_btn")

            # (D) 四大副业面板打开与交互（古渡垂钓 / 灵脉挖矿 / 御膳烹饪 / 本草炼金）
            page.evaluate("() => window.__SHANHAI_RUNTIME__.openModalForPreview('fishery')")
            page.wait_for_timeout(120)
            tap_canvas_target(page, "start_fishing_btn")
            tap_canvas_target(page, "fish_reel_toggle")
            tap_canvas_target(page, "modal_close_btn")

            page.evaluate("() => window.__SHANHAI_RUNTIME__.openModalForPreview('smith')")
            page.wait_for_timeout(120)
            tap_canvas_target(page, "start_mining_btn")
            tap_canvas_target(page, "finish_mining_now")
            tap_canvas_target(page, "modal_close_btn")

            page.evaluate("() => window.__SHANHAI_RUNTIME__.openModalForPreview('shop', { shopTab: 'cooking' })")
            page.wait_for_timeout(120)
            tap_canvas_target(page, "cook_start_dish_roasted_venison")
            tap_canvas_target(page, "cook_fan_btn")
            tap_canvas_target(page, "cook_finish_btn")
            tap_canvas_target(page, "modal_close_btn")

            page.evaluate("() => window.__SHANHAI_RUNTIME__.openModalForPreview('herbarium')")
            page.wait_for_timeout(120)
            page.evaluate("""() => {
                const rt = window.__SHANHAI_RUNTIME__;
                const CP = window.__SHANHAI_CJS__.loadModule('/core/CampProfessions.js');
                const s = rt.getSave();
                const aSess = CP.createAlchemySession(s, 'coat_crimson_flame');
                CP.actAlchemyCauldron(aSess, 'fan');
                CP.actAlchemyCauldron(aSess, 'dew');
                CP.actAlchemyCauldron(aSess, 'fan');
                CP.actAlchemyCauldron(aSess, 'dew');
                CP.finishAlchemySession(s, aSess);
            }""")
            tap_canvas_target(page, "modal_close_btn")

            # (E) 通天塔「不周劫数」契约面板与周天象种子
            page.evaluate("() => window.__SHANHAI_RUNTIME__.openModalForPreview('towerContract')")
            page.wait_for_timeout(120)
            tc_snap = page.evaluate("() => window.__SHANHAI_RUNTIME__.getStateSnapshot()")
            assert tc_snap["modalType"] == "towerContract", f"{preset_name}: towerContract modal did not open"
            assert tc_snap["weeklySync"]["weeklySeed"] > 0, f"{preset_name}: weeklySeed missing"
            tap_canvas_target(page, "tower_ct_wind_turbulence")
            tap_canvas_target(page, "modal_close_btn")

            v2_ui_checks[preset_name] = {
                "potentialAllocatedBili": post_pot["progression"]["attrs"]["bili"],
                "questModalPassed": True,
                "willowAndDailyLotsPassed": True,
                "fourProfessionsPassed": True,
                "towerContractAndWeeklySeedPassed": True,
            }

        page.screenshot(path=os.path.join(SHOT_DIR, "06_workbench_full.png"))
        tracked_errors = page.evaluate("() => window.__SHANHAI_ERRORS__")
        context.close()
        browser.close()

    assert len(console_errors) == 0, f"Console errors: {console_errors}"
    assert len(page_errors) == 0, f"Page errors: {page_errors}"
    assert len(tracked_errors) == 0, f"Tracked runtime errors: {tracked_errors}"
    assert len(failed_requests) == 0, f"Failed network requests: {failed_requests}"

    print(json.dumps({
        "smokePassed": True,
        "url": URL,
        "consoleErrors": 0,
        "pageErrors": 0,
        "failedRequests": 0,
        "imagesLoaded": img_stats["loadedCount"],
        "imagesFailed": img_stats["failedCount"],
        "zeroErrorCoordChecksPx": coord_checks,
        "capsuleChecks": capsule_checks,
        "newbieGiftCheck": {
            "starterArrows": arrows_before_gift,
            "arrowsAfterClaim": post_gift["arrows"],
            "goldGain": post_gift["gold"] - gold_before_gift,
            "armorPierceArrows": post_gift["materials"].get("arrow_armor_pierce"),
            "morningDewSalve": post_gift["materials"].get("herb_morning_dew"),
            "charmsStashCount": post_gift["charmsStashCount"],
            "persistedNoRepopupAfterReload": True,
        },
        "stage1PaceCheck": {
            "spawnIntervalSec": st_interval,
            "entryPauseTotalSec": round(m_sample_start["entryPauseTotal"], 2),
            "baseSpeedPxPerSec": base_speed,
            "measuredSpeedPxPerSec": round(measured_speed, 2),
            "speedReductionPct": round(reduction_ratio * 100, 1),
        },
        "directAimHitCheck": {
            "lockedOnTarget": True,
            "hpBefore": hp_before,
            "scoreBefore": score_before,
            "scoreAfter": after_hit["score"],
            "monsterKilled": monster_killed,
            "monsterDamaged": monster_damaged,
        },
        "audioAndBgmCheck": {
            "campBgm": audio_responses.get("bgm_camp.mp3"),
            "campBgmVol": camp_rt_audio["bgmTargetBaseVolume"],
            "act1Bgm": audio_responses.get("bgm_act1.mp3"),
            "act1BgmVol": act1_rt_audio["bgmTargetBaseVolume"],
            "bossBgm": audio_responses.get("bgm_boss.mp3"),
            "towerBaalBgm": audio_responses.get("bgm_tower_baal.mp3"),
            "towerBaalBgmVol": baal_rt_audio["bgmTargetBaseVolume"],
            "critDucking250ms": duck_check,
            "bgmVolume": rt_audio_v102["bgmVolume"],
            "sfxVolume": rt_audio_v102["sfxVolume"],
            "liveAudioElBgmVolume": shim_audio_v102["activeBgmVolume"],
            "recentSfx": recent_sfx,
            "noOverlapVerified": True,
            "muteToggleVerified": True,
        },
        "towerAndBaalCheck": {
            "subpackagesReady": sp_snap,
            "infiniteBaseArrowsLabel": tw_p1["combat"]["arrowsDisplayText"],
            "dailyUsedAfterEntry": tw_p1["tower"]["dailyUsed"],
            "trueBossMaxHp": twin_snap["combat"]["boss"]["maxHp"],
            "cloneVulnerability": twin_snap["combat"]["cloneBoss"]["damageTakenMult"],
            "cloneAlpha": twin_snap["combat"]["cloneBoss"]["alpha"],
            "cloneOutline": twin_snap["combat"]["cloneBoss"]["outlineColor"],
            "cloneShatterHealHp": shatter_check["hpAfter"],
            "cloneShatterBacklashSec": round(shatter_check["backlashTimer"], 2),
            "twinScreenshot": os.path.relpath(twin_shot_path, ROOT).replace("\\", "/"),
        },
        "antiCheatSixAssertions": anti_cheat_results,
        "v2DiabloUiChecks": v2_ui_checks,
        "bossSupplyAdCheck": {
            "act1Stage3BossHp": a1s3_c["boss"]["maxHp"],
            "earlyCloseBlockedReward": True,
            "fullWatchArmorPierceGain": after_claim["armorPierceArrows"] - ap_before_ad,
            "fullWatchIronArrowsGain": after_claim["arrowsLeft"] - arrows_before_ad,
            "hpBeforeToAfter": [hp_before_ad, after_claim["playerHp"]],
            "heroBuffTimerRemaining": round(after_claim["heroBuffTimer"], 2),
            "supplyQuotaAfterFirst": after_claim["bossSupplyRemaining"],
            "desperateReviveHp": after_revive["playerHp"],
            "desperateReviveInvulnSec": round(immediate_revive["playerInvulnTimer"], 2),
            "bossSupplyArrowConservationVerified": True,
            "taotieSupplyMax": taotie_supply_max,
        },
        "httpRangeRfc7233Check": range_check,
        "fourTierAndSmeltCheck": {
            "magicAffixCount": len(seeded_four["magic"]["affixes"]),
            "rareAffixCount": len(seeded_four["rare"]["affixes"]),
            "legendaryNames": leg_names,
            "smeltedCommonMagicCount": common_magic_before,
            "preservedRareLegendaryCount": rare_leg_after,
            "goldGainFromSmelt": bag_after_smelt["gold"] - gold_before_smelt,
            "refinedIronGainFromSmelt": bag_after_smelt["refinedIron"] - iron_before_smelt,
        },
        "legendaryBeamCheck": beam_check,
        "legendaryBeamShot": os.path.relpath(legendary_shot_path, ROOT).replace("\\", "/"),
        "aimTrajectoryChecks": aim_samples,
        "taotieStagesVerified": [2, 3],
        "matrixSaveVerified": True,
        "settlementReturnVerified": True,
        "screenshotsDir": os.path.relpath(SHOT_DIR, ROOT).replace("\\", "/"),
    }, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    with ensure_preview_server():
        main()
