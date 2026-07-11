# DESIGN.md

Design system for TacticalBoard's UI chrome (toolbar, sidebar, trash zone, formation modal, empty state). The pitch/player rendering itself (`components/Pitch.tsx`, `components/PlayerNode.tsx`) is a separate, intentionally-unstyled game surface and is not covered here.

Direction: **Pitch Neon** — a modern sports-tech/esports aesthetic, chosen over two alternatives (angular clip-path panels, HUD/scanline overlay) via hand-built mockup comparison. Full commitment to bold accents; this is a personal/casual-use tool, not a "boardroom trust" surface.

## Tokens

All tokens are defined in `global.css` via a Tailwind v4 `@theme` block (dark values) with overrides under `[data-theme="light"]`. Tailwind utility classes (`bg-surface`, `text-text-primary`, `rounded-lg`, `font-display`, etc.) pick up the active theme automatically — no `dark:` variant is used anywhere in this codebase.

### Color

| Token | Dark (default) | Light | Used for |
|---|---|---|---|
| `--color-app-bg` | `#0a0e12` | `#f4f6f4` | App background, canvas background |
| `--color-surface` | `#111820` | `#ffffff` | Toolbar/sidebar/modal panel fill |
| `--color-border` | `rgba(163,255,102,0.2)` | `rgba(63,107,22,0.18)` | Panel borders |
| `--color-accent-fill` | `#a3ff66` | `#a3ff66` | Fills/glows/rings/active-state backgrounds |
| `--color-accent-text` | `#a3ff66` | `#3f6b16` | Any text/icon use of the accent — lime fails WCAG contrast on white, so light mode gets a deep pitch-green instead |
| `--color-home` | `#ef4444` | `#ef4444` | Home team — matches `PlayerNode.tsx` exactly, unchanged by this redesign |
| `--color-away` | `#3b82f6` | `#3b82f6` | Away team — matches `PlayerNode.tsx` exactly, unchanged by this redesign |
| `--color-text-primary` | `#ffffff` | `#14181c` | Primary text |
| `--color-text-secondary` | `#9aa5b1` | `#5b6570` | Secondary/muted text, replaces old low-contrast `white/40` uses |

Trash zone has its own tokens (`--color-trash-idle-fill`, `--color-trash-active-fill`, `--color-trash-active-border`, `--color-trash-icon`) because it's a Konva canvas element, not DOM — see "Canvas theming" below.

### Typography

- Display (`font-display`, Rajdhani 600/700, self-hosted via `@fontsource/rajdhani`): toolbar labels, section labels ("Squad"), modal headings, button labels. Always uppercase with wide tracking.
- Body (`font-body`, Inter 400/500/600, self-hosted via `@fontsource/inter`): formation names/descriptions, empty-state copy, any longer text.
- Both load with `font-display: swap` (fontsource's default) so text renders immediately in a fallback font on slow connections.
- Minimum text size in chrome is 11px, always paired with `--color-text-secondary` (a real color token, never a low-opacity white).

### Radius scale

`--radius-lg` (20px), `--radius-md` (10px), `--radius-sm` (6px) override Tailwind's built-in `rounded-lg`/`rounded-md`/`rounded-sm` utilities — use those utility classes directly, no custom radius utility names. Large containers (toolbar bar, sidebar panel, modal panel) get `rounded-lg`; nested interactive controls (buttons, formation cards) get `rounded-md`; small badges get `rounded-sm`. Circular elements (player avatar buttons, color swatches, the ball icon) stay `rounded-full` — that's functional, not decorative, and isn't part of this scale.

## Canvas theming

`TrashZone.tsx` renders via `react-konva` (`Rect`/`Group` with `fill`/`stroke` JS props). CSS custom properties don't reach Konva shape props — the CSS cascade only applies to DOM elements. `TrashZone` reads resolved values via `getComputedStyle(document.documentElement)` on mount and watches `data-theme` attribute changes with a `MutationObserver`, re-rendering with the current theme's colors. Any future Konva-rendered UI chrome (not the pitch/player game surface, which is out of scope) needs the same pattern.

## Layout

Toolbar sits bottom-center, squad sidebar bottom-left, trash bottom-right — all three primary control clusters live in the mobile thumb-reachable band (this app is landscape-locked on phones). This was a deliberate change from an earlier top-center/left-center layout, made during design review for mobile ergonomics.

## Component reuse

`ToolbarButton` (defined locally in `App.tsx`, not a separate file) is a shared style helper for the ~8 toolbar-style buttons (tool select, formations, undo/redo, clear, reset, theme toggle) — collapses active/inactive/disabled state styling into one place instead of duplicating it per button. Sidebar player buttons (Home/Away/Ball) are circular avatar-style with dynamic number/badge content and stay bespoke — they don't share enough structure with `ToolbarButton` to be worth forcing into the same helper.

## Known gaps

See `TODOS.md` — light-mode contrast has only been spot-checked for the accent token, and there's no automated test coverage for any of this yet (project has zero test infrastructure).
