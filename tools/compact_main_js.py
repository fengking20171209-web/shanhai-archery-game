#!/usr/bin/env python3
r"""
Regex-safe comment & leading-whitespace compaction for stable main-package JS modules
to preserve WeChat Mini Game main package <= 2400 KB headroom while keeping 1 statement/line.
Only strips standalone comment lines (^\s*//), standalone /*...*/ block comments, and leading line spaces.
"""
import os
import re
import subprocess

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

TARGETS = [
    "core/CampProfessions.js",
    "core/AudioManager.js",
    "core/CampMinigames.js",
    "core/StoryEngine.js",
    "core/AdManager.js",
    "core/OnlineSeedSync.js",
    "core/MeleeAttackVfxSystem.js",
    "core/AssetManifest.js",
    "core/AssetLoader.js",
    "core/BossAI.js",
    "core/Ballistics.js",
    "core/CharacterProgression.js",
    "core/LootEngine.js",
    "core/SaveContract.js",
    "core/HuntingRenderer.js",
    "core/QuestEngine.js",
    "core/TowerController.js",
    "core/MartialArts.js",
    "core/HuntController.js",
]


def compact_js_safe(src: str) -> str:
    # Remove standalone block comments (starting at beginning of line with optional spaces)
    src = re.sub(r"(?m)^[ \t]*/\*[\s\S]*?\*/[ \t]*\r?\n?", "", src)
    out_lines = []
    in_tpl = False
    for raw_ln in src.splitlines():
        if not in_tpl:
            s = raw_ln.strip()
            if not s or s.startswith("//"):
                continue
            out_lines.append(s)
        else:
            out_lines.append(raw_ln.rstrip("\r"))
        # Toggle backtick state ignoring escaped backticks \`
        bt_count = len(re.findall(r"(?<!\\)`", raw_ln))
        if bt_count % 2 == 1:
            in_tpl = not in_tpl
    return "\n".join(out_lines) + "\n"


def main():
    saved_total = 0
    for rel in TARGETS:
        fp = os.path.join(ROOT, rel)
        if not os.path.isfile(fp):
            continue
        with open(fp, "r", encoding="utf-8") as f:
            orig = f.read()
        comp = compact_js_safe(orig)
        chk = subprocess.run(
            ["node", "-e", "const vm=require('vm'),fs=require('fs'); new vm.Script(fs.readFileSync(0,'utf8'));"],
            input=comp,
            capture_output=True,
            text=True,
            encoding="utf-8",
            timeout=10,
        )
        if chk.returncode != 0:
            print(f"SKIP {rel}: {chk.stderr}")
            continue
        b_old = len(orig.encode("utf-8"))
        b_new = len(comp.encode("utf-8"))
        if b_new < b_old:
            with open(fp, "w", encoding="utf-8", newline="\n") as f:
                f.write(comp)
            saved_total += b_old - b_new
            print(f"{rel}: {b_old/1024:.2f} KB -> {b_new/1024:.2f} KB (saved {(b_old-b_new)/1024:.2f} KB)")
    print(f"Total saved: {saved_total/1024:.2f} KB")


if __name__ == "__main__":
    main()
