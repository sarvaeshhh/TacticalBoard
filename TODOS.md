# TODOS.md

## Full light-mode visual QA pass

**What:** Check every color token (not just the accent) for contrast/legibility in light mode — team colors, borders, secondary text.

**Why:** The design review that introduced light mode only specifically verified the accent color's light-mode contrast (`--color-accent-text` was deliberately darkened for this reason). Other tokens haven't been individually contrast-checked in light mode yet.

**Depends on:** The Pitch Neon redesign being implemented (needs the light mode build to exist before it can be tested).

**Context:** Toggle to light mode (toolbar sun/moon button) and read through every panel — toolbar, sidebar, trash zone, formation modal, empty state — checking text legibility and border visibility against `#f4f6f4`/`#ffffff` backgrounds.

## Introduce a test framework

**What:** Install Vitest + React Testing Library. Starting scope: the theme init/toggle flow (`resolveInitialTheme()` in `App.tsx`) and the formation-apply confirm gate (`shouldConfirmReplace()` in `App.tsx`, confirm sub-view in `components/FormationModal.tsx`).

**Why:** This project has zero automated tests. These two flows are the first real candidates — both are already factored into pure/testable functions specifically so tests can be added later without a render-heavy setup.

**Depends on:** Nothing blocking — can be picked up independently.

**Context:** Deferred during the Pitch Neon redesign's engineering review after an outside-voice (cross-model) challenge — installing first-ever test infrastructure was judged disproportionate scope for a hobby-scale visual redesign PR. `resolveInitialTheme()` needs cases for: stored value present, no stored value (falls back to `matchMedia`), and `localStorage` throwing (private browsing). `shouldConfirmReplace()` needs cases for: empty board (false), items present (true), drawings present (true).

(Canvas keyboard/screen-reader accessibility was also considered during the redesign review and explicitly declined as a TODO — not tracked, judged not valuable enough for this tool's actual usage.)
