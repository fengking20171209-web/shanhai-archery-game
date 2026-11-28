#!/usr/bin/env python3
"""
《山海猎魂录》v2.0 微信小游戏隐私接口静态扫描器
扫描所有入包运行源码（game.js、core/*.js、subpackages/**/*.js），
枚举全部 wx.* 调用，拦截未授权隐私接口，并核验 AdManager 真机无假广告弹窗安全守卫。
输出：operations/manifests/wx_privacy_api_audit.json
"""

import datetime
import json
import os
import re

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT_PATH = os.path.join(ROOT, "operations", "manifests", "wx_privacy_api_audit.json")

FORBIDDEN_PRIVACY_APIS = {
    "getLocation",
    "getFuzzyLocation",
    "startLocationUpdate",
    "startLocationUpdateBackground",
    "chooseLocation",
    "getPhoneNumber",
    "chooseAddress",
    "getUserInfo",
    "getUserProfile",
    "getWeRunData",
    "chooseInvoice",
    "chooseInvoiceTitle",
    "addPhoneContact",
    "getClipboardData",
    "startRecord",
    "getRecorderManager",
    "chooseImage",
    "chooseMedia",
    "chooseVideo",
    "saveImageToPhotosAlbum",
    "openBluetoothAdapter",
}

ALLOWED_PRIVACY_DECLARATION = {
    "device_info": ["getWindowInfo", "getSystemInfoSync", "getMenuButtonBoundingClientRect", "getPerformance"],
    "tencent_ad_component": ["createRewardedVideoAd"],
    "runtime_core_non_privacy": [
        "createCanvas",
        "createOffscreenCanvas",
        "createImage",
        "createGameClubButton",
        "createInnerAudioContext",
        "setInnerAudioOption",
        "onAudioInterruptionBegin",
        "onAudioInterruptionEnd",
        "onTouchStart",
        "onTouchMove",
        "onTouchEnd",
        "onTouchCancel",
        "onWindowResize",
        "onShow",
        "onHide",
        "setNavigationBarColor",
        "setStatusBarStyle",
        "vibrateShort",
        "showToast",
        "getStorageSync",
        "setStorageSync",
        "removeStorageSync",
        "getFileSystemManager",
        "preDownloadSubpackage",
        "loadSubpackage",
        "shareAppMessage",
        "downloadFile",
        "request",
        "getOpenDataContext",
        "cloud",
        "env",
        "__isPreviewShim",
    ],
}


def strip_js_comments(src):
    no_block = re.sub(r"/\*[\s\S]*?\*/", lambda m: "\n" * m.group(0).count("\n"), src)
    lines = []
    for ln in no_block.splitlines():
        lines.append(re.sub(r"//.*$", "", ln))
    return lines


def scan_privacy_apis():
    target_files = [os.path.join(ROOT, "game.js")]
    for sub in ("core", "subpackages", "pkg_tavern", "pkg_loot"):
        base = os.path.join(ROOT, sub)
        if not os.path.isdir(base):
            continue
        for dp, _, fns in os.walk(base):
            for fn in sorted(fns):
                if fn.endswith(".js"):
                    target_files.append(os.path.join(dp, fn))

    wx_api_re = re.compile(r"\bwx\.([A-Za-z_][A-Za-z0-9_]*)")
    api_usages = {}
    forbidden_hits = []
    undeclared_hits = []

    all_allowed = set()
    for grp_apis in ALLOWED_PRIVACY_DECLARATION.values():
        all_allowed.update(grp_apis)

    for fp in sorted(target_files):
        rel = os.path.relpath(fp, ROOT).replace("\\", "/")
        with open(fp, "r", encoding="utf-8") as f:
            src = f.read()
        lines = strip_js_comments(src)
        for lineno, ln in enumerate(lines, 1):
            for m in wx_api_re.finditer(ln):
                api = m.group(1)
                api_usages.setdefault(api, []).append(f"{rel}:{lineno}")
                if api in FORBIDDEN_PRIVACY_APIS:
                    forbidden_hits.append({"api": api, "location": f"{rel}:{lineno}"})
                elif api not in all_allowed:
                    undeclared_hits.append({"api": api, "location": f"{rel}:{lineno}"})

    # 核验 AdManager.js 真机无假广告弹窗安全守卫
    ad_mgr_path = os.path.join(ROOT, "core", "AdManager.js")
    with open(ad_mgr_path, "r", encoding="utf-8") as af:
        ad_src = af.read()
    ad_guard_checks = {
        "previewModeBoundToPreviewShimOnly": "wx.__isPreviewShim === true" in ad_src and "globalPreviewMode = Boolean(enabled) && Boolean(PlatformAdapter.hasWx() && wx.__isPreviewShim === true)" in ad_src,
        "realDeviceUsesAuditSafeAssistInsteadOfFakePopup": "mode: 'audit_safe_assist'" in ad_src and "isPreviewRewardedAdAvailable()" in ad_src,
        "noFakeCountdownDomInAdManager": not bool(re.search(r"\b(document|window|HTMLElement|alert)\b", ad_src)),
    }

    bj_tz = datetime.timezone(datetime.timedelta(hours=8))
    all_ok = (
        len(forbidden_hits) == 0
        and len(undeclared_hits) == 0
        and all(ad_guard_checks.values())
    )
    report = {
        "project": "shanhai-archery-miniapp",
        "version": "2.0.0",
        "auditPassed": all_ok,
        "scannedFileCount": len(target_files),
        "privacyGuideAlignment": "设备信息 + 腾讯官方广告组件 + 匿名开放数据域数值同步（零敏感个人隐私越权接口）",
        "uniqueWxApis": sorted(api_usages.keys()),
        "apiCallCounts": {k: len(v) for k, v in sorted(api_usages.items())},
        "apiLocations": {k: v for k, v in sorted(api_usages.items())},
        "forbiddenPrivacyHits": forbidden_hits,
        "undeclaredApiHits": undeclared_hits,
        "adManagerRealDeviceSafety": ad_guard_checks,
        "timestamp": datetime.datetime.now(bj_tz).isoformat(),
    }

    os.makedirs(os.path.dirname(OUT_PATH), exist_ok=True)
    with open(OUT_PATH, "w", encoding="utf-8", newline="\n") as outf:
        json.dump(report, outf, ensure_ascii=False, indent=2)

    return report


if __name__ == "__main__":
    rep = scan_privacy_apis()
    print(json.dumps({
        "auditPassed": rep["auditPassed"],
        "scannedFileCount": rep["scannedFileCount"],
        "uniqueWxApiCount": len(rep["uniqueWxApis"]),
        "forbiddenPrivacyHits": rep["forbiddenPrivacyHits"],
        "undeclaredApiHits": rep["undeclaredApiHits"],
        "adManagerRealDeviceSafety": rep["adManagerRealDeviceSafety"],
        "output": "operations/manifests/wx_privacy_api_audit.json",
    }, ensure_ascii=False, indent=2))
    if not rep["auditPassed"]:
        raise SystemExit(1)
