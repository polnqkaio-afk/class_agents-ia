---
description: Write durable, useful code comments that teach future Copilot sessions about intent and constraints.
applyTo: "**/*.{ts,tsx,js,mjs,py}"
---

# Comments for future Copilot sessions

- Use comments to preserve domain knowledge, invariants, lifecycle constraints, and non-obvious reasons that are not clear from the code. Explain what future changes must preserve and why.
- Do not narrate syntax or restate a function, variable, or type name; skip comments when the code is already self-explanatory.
- Keep comments accurate as behavior changes, and remove them when their underlying constraint no longer applies.

For example, prefer `// Keep animation state per villager so one NPC's action never changes another's pose.` over `// Create the villager state.`
