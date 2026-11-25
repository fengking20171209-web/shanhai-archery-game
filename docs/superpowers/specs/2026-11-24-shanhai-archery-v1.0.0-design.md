# Shan Hai Lie Hun Lu v1.0.0 Design

## Intent
Initialize "Shan Hai Lie Hun Lu" (山海猎魂录) for a v1.0.0 release that is fully functional for WeChat Miniapp/Game deployment.

## Goals
- 60 FPS vertical 9:16 combat engine.
- Fully functional Camp System (5 NPCs, 5 Heroes, shops).
- Loot system with rarity (white/magic/rare/legendary) and light effects.
- Lightweight audio synthesis (6 local wav files).
- Zero UGC input compliance (no inputs, no textareas).
- Compliant with all 6 architectural red lines.

## Constraints
- 6 Red Lines: 0 MCP, No D: disk, No external browser debug ports, TCB_SITE=domestic, No forbidden AI, No UGC inputs.
- Packaging: Total main package <= 2.5 MB.
- Performance: 60 FPS, ObjectPool for all particles/arrows.
- Platform: WeChat Miniapp, ready for Game category transition.

## Approaches
- **Modular Data-Driven Architecture**: All logic in `core/`, data in `data/`, UI in `pages/`.
- **Performance-First Rendering**: Use `<canvas type="2d">` for 60 FPS.
- **Native Compliance**: Pre-bake assets, use static WebP and compressed audio, zero UGC input fields.

## Builder Check
- All core modules to be implemented in pure JS without external DOM dependencies.
- Audio synthesis via native Python script.
- Deployment readiness via `tools/gate_deploy_ready.py`.
