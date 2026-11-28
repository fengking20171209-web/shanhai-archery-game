import json
import os


def sync_bundle():
    root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    data_dir = os.path.join(root, "data")
    mapping = {
        "scenes": "scenes_3acts.json",
        "equipment": "equipment_seed.json",
        "characters": "characters_10.json",
        "dialogues": "dialogues_v1.json",
        "tower": "tower_10floors.json",
        "quests": "quests_5acts.json",
        "professions": "professions_v2.json",
    }
    payload = {}
    for key, filename in mapping.items():
        fpath = os.path.join(data_dir, filename)
        with open(fpath, "r", encoding="utf-8") as f:
            payload[key] = json.load(f)

    out_path = os.path.join(data_dir, "DataBundle.js")
    body = (
        "// Auto-synced from data/*.json for WeChat MiniProgram runtime compatibility\n"
        "module.exports="
        + json.dumps(payload, ensure_ascii=False, separators=(",", ":"))
        + ";\n"
    )
    with open(out_path, "w", encoding="utf-8", newline="\n") as f:
        f.write(body)
    byte_len = len(body.encode("utf-8"))
    print(f"Synced DataBundle.js ({byte_len} UTF-8 bytes, {byte_len / 1024:.2f} KB)")


if __name__ == "__main__":
    sync_bundle()
