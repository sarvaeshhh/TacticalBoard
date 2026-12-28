# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

```bash
npm install       # install dependencies
npm run dev       # start Vite dev server on port 3005 (host 0.0.0.0, allowedHosts: true)
npm run build     # production build
npm run preview   # preview production build
```

There is no test runner, lint config, or type-check script configured in this project. `tsc` is not run separately (`noEmit: true`, bundler handles transpilation via esbuild/Vite).

Requires a `.env.local` with `GEMINI_API_KEY` (injected into the client bundle by `vite.config.ts` as `process.env.API_KEY` / `process.env.GEMINI_API_KEY`), though it is not currently consumed by any app code. Note: Vite's `define` is a build-time text substitution, not a secret store — if this key is ever read from app code, it ships in plaintext to every browser. Do not use it for anything beyond a public/client-safe key.

## Architecture

TacticalBoard is a single-page React app for drawing soccer tactics on a canvas (players, freehand pen, arrows). All rendering is done with Konva via `react-konva`; there is no routing and effectively one screen (`App.tsx`).

### Virtual coordinate system

The core architectural pattern to understand before touching canvas code: **all game objects (players, drawings) store positions in a fixed virtual coordinate space**, not screen pixels.

- `VIRTUAL_WIDTH = 1050`, `VIRTUAL_HEIGHT = 680` (defined in `App.tsx`), approximating a 105:68 soccer pitch.
- A single Konva `Group` wraps the pitch, players, and drawings, and is scaled/translated (`scaleX/scaleY = safeScale`, `x = boardX`, `y = boardY`) to fit whatever the container's actual pixel size is ("contain" fit with 0.95 padding).
- Because everything game-related lives inside that scaled `Group`, node-local coordinates (`e.target.x()`, `e.target.y()`) are already virtual coordinates — no manual conversion needed when reading drag positions.
- Screen-space points (e.g. pointer position from `stage.getPointerPosition()`) must be converted to virtual space via `getVirtualPoint()` before being stored in state (used when starting/continuing a pen or arrow drawing).
- The Stage has a second, unscaled `Layer` for UI elements that must stay in screen space regardless of pitch scaling — currently just `TrashZone`, which is positioned using raw `containerSize` in screen pixels.

When adding new interactive canvas elements, decide up front whether their state should be virtual-space (goes inside the scaled Group, e.g. anything tied to the pitch) or screen-space (goes in the unscaled UI layer, e.g. HUD elements).

### State and history

`App.tsx` holds all state (`items: BoardItem[]`, `drawings: Drawing[]`, `selectedId`, `toolMode`, etc.) — there is no external state library or context. Undo/redo is implemented as a manual snapshot stack (`history` / `historyStep` in `App.tsx`): every mutating action (add item, drag end, finish a drawing stroke) calls `addToHistory(items, drawings)` to push a full snapshot. When adding a new mutation, remember to call `addToHistory` afterward or it won't be undoable.

The board (items, drawings, jersey counters) is saved to `localStorage` by an effect in `App.tsx` and loaded through `boardStorage.ts`, which validates the stored data. Undo history is not saved. When changing `BoardItem` or `Drawing`, update the validators there too, and bump `VERSION` if old saved boards would no longer be valid.

Drag-to-delete works by comparing a dragged node's **absolute** screen position (`e.target.getAbsolutePosition()`) against the trash zone's screen-space bounds, since the trash icon lives in the unscaled UI layer while the dragged item lives in the scaled virtual-space group. Tapping the trash also deletes the selected item.

### Components

- `App.tsx` — all state, toolbar/sidebar UI, Stage/Layer setup, drag/drawing/history logic.
- `components/Pitch.tsx` — pure presentational pitch markings (boundary, halfway line, penalty/goal areas, corner arcs), driven entirely by the `width`/`height` (virtual resolution) props passed in.
- `components/PlayerNode.tsx` — a single player/ball token; color and radius are derived from `ItemType` (`HOME_PLAYER` red `#ef4444`, `AWAY_PLAYER` blue `#3b82f6`, `BALL` white); draggable only in `ToolMode.SELECT`.
- `components/TrashZone.tsx` — screen-space drop target rendered as hand-drawn Konva shapes (no image assets).
- `types.ts` — `ItemType`, `ToolMode`, `BoardItem`, `Drawing`, `StageSize`. Check here first when extending the data model.

### Styling

Tailwind CSS v4 via `@tailwindcss/vite` plugin, wired through `global.css`'s `@import 'tailwindcss';` entrypoint with a native `@theme { ... }` block defining the design token system (colors, radius scale, fonts) plus `[data-theme='light']` overrides — see `DESIGN.md`. `tailwind.config.js` is not referenced (no `@config` directive) and is effectively inert. Almost all UI chrome (toolbar, sidebar, tooltips) is styled inline with Tailwind utility classes directly in `App.tsx` rather than extracted into components, aside from a local `ToolbarButton` helper that collapses repeated button style logic.

### Mobile / responsive behavior

`App.tsx` attempts to lock screen orientation to landscape via the Screen Orientation API on resize when in portrait (best-effort, silently ignored if unsupported). Canvas sizing reacts to `containerRef`'s `offsetWidth/offsetHeight` on window resize.
