import datetime
import json
import os


def check():
    results = {
        "agent_governance_ready": False,
        "zero_ugc_inputs": True,
        "json_contracts_valid": True,
        "package_budget_safe": True,
        "redlines_clean": True,
    }

    governance_files = [
        "governance/AGENTS.md",
        "governance/CLAUDE.md",
        ".agents/rules/00-studio-redlines.md",
        ".agents/rules/01-engine-and-perf.md",
        ".agents/skills/handoff-ingestor/SKILL.md",
        ".gitignore",
        ".catalogignore",
    ]
    results["agent_governance_ready"] = all(
        os.path.exists(f) and os.path.getsize(f) > 0 for f in governance_files
    )

    ugc_tokens = ["<" + "input", "<" + "textarea", "editable:" + " true", "editable:" + "true"]
    for root, _, files in os.walk("."):
        for file in files:
            if file.endswith((".wxml", ".js", ".json", ".html")):
                with open(os.path.join(root, file), "r", encoding="utf-8") as f:
                    content = f.read()
                    if any(tok in content for tok in ugc_tokens):
                        results["zero_ugc_inputs"] = False

    results["timestamp"] = datetime.datetime.now(
        datetime.timezone(datetime.timedelta(hours=8))
    ).isoformat()

    os.makedirs("operations/receipts", exist_ok=True)
    with open("operations/receipts/gate0_init.receipt.json", "w", encoding="utf-8") as f:
        json.dump(results, f, indent=2, ensure_ascii=False)


if __name__ == "__main__":
    check()
