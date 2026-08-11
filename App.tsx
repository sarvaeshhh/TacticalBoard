import React, { useState, useRef, useEffect } from 'react';
import { Stage, Layer, Transformer, Line, Arrow, Group } from 'react-konva';
import Konva from 'konva';
import { MousePointer2, Pen, Move, RotateCcw, Eraser, Undo2, Redo2, LayoutTemplate, Sun, Moon, MoreHorizontal } from 'lucide-react';
import { Pitch } from './components/Pitch';
import { PlayerNode } from './components/PlayerNode';
import { TrashZone } from './components/TrashZone';
import { FormationModal } from './components/FormationModal';
import { BoardItem, ItemType, ToolMode, Drawing } from './types';
import { Formation, createFormationItems } from './formations';
import './global.css';

// Virtual Board Resolution (Logic coordinates)
// Standard Pitch Ratio approx 105:68. We use a high resolution for clarity.
// Items always live in this landscape space -- portrait is a display-time
// rotation of the board group, not a second coordinate system.
const VIRTUAL_WIDTH = 1050;
const VIRTUAL_HEIGHT = 680;

// The bottom chrome is a flex sibling of the canvas, so the pitch no longer has
// to leave room for overlays -- this is just breathing room against the edges.
const FIT_PADDING = 0.98;

// Below this container width we drop to 40px controls and a tighter toolbar so
// the primary bar still fits a 390px phone without clipping.
const COMPACT_WIDTH = 640;

const TRASH_SIZE = 60;
const TRASH_SIZE_COMPACT = 56;

// Screen-space touch minimum (44px diameter = 22px radius) that canvas objects
// must meet regardless of how far the board is scaled down.
const MIN_TOUCH_RADIUS = 22;

// Pen strokes are decimated to points at least this far apart in virtual units.
// touchmove fires at 60-120Hz and every event re-maps the whole drawings array.
const MIN_POINT_DISTANCE = 4;

export type Theme = 'light' | 'dark';
const THEME_STORAGE_KEY = 'theme';

// Pure decision functions, kept outside the component so they're testable
// independent of React rendering (see TODOS.md for adding a test framework).
export function resolveInitialTheme(): Theme {
  try {
    const stored = localStorage.getItem(THEME_STORAGE_KEY);
    if (stored === 'light' || stored === 'dark') return stored;
  } catch {
    // localStorage unavailable (private browsing, storage disabled, etc.) --
    // fall through to system preference.
  }
  return window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

export function shouldConfirmReplace(items: BoardItem[], drawings: Drawing[]): boolean {
  return items.length > 0 || drawings.length > 0;
}

// Chooses between drawing the board landscape or rotated a quarter turn, by
// picking whichever orientation fits the container at a larger scale. Keyed off
// fit rather than `width < height` so it degrades sensibly at any aspect ratio.
//
// Rotation is -90 (counter-clockwise) so the left-hand goal lands at the BOTTOM,
// matching the convention that home defends the bottom in a portrait view.
export function computeBoardLayout(containerWidth: number, containerHeight: number) {
  const fit = (w: number, h: number) => Math.min(containerWidth / w, containerHeight / h);

  const landscapeScale = fit(VIRTUAL_WIDTH, VIRTUAL_HEIGHT);
  const portraitScale = fit(VIRTUAL_HEIGHT, VIRTUAL_WIDTH);
  const rotated = portraitScale > landscapeScale;

  const scale = (rotated ? portraitScale : landscapeScale) * FIT_PADDING;
  // Fallback to avoid division-by-zero before the first measurement.
  const safeScale = scale || 0.1;

  const drawnWidth = (rotated ? VIRTUAL_HEIGHT : VIRTUAL_WIDTH) * safeScale;
  const drawnHeight = (rotated ? VIRTUAL_WIDTH : VIRTUAL_HEIGHT) * safeScale;

  // Under rotation -90 a local point (x,y) maps to (y,-x), so the drawn box sits
  // at negative y. Shifting down by its height brings it back into view.
  return {
    rotated,
    safeScale,
    boardRotation: rotated ? -90 : 0,
    boardX: (containerWidth - drawnWidth) / 2,
    boardY: (containerHeight - drawnHeight) / 2 + (rotated ? drawnHeight : 0),
  };
}

// --- Shared toolbar button, collapses the ~8 near-duplicate button blocks
// that used to be hand-styled individually (active/inactive/disabled states).
interface ToolbarButtonProps {
  onClick: () => void;
  title: string;
  active?: boolean;
  disabled?: boolean;
  variant?: 'default' | 'accent';
  className?: string;
  children: React.ReactNode;
}

const ToolbarButton: React.FC<ToolbarButtonProps> = ({ onClick, title, active, disabled, variant = 'default', className = '', children }) => {
  const activeClasses = variant === 'accent'
    ? 'bg-accent-fill text-app-bg shadow-lg'
    : 'bg-accent-fill/15 text-accent-text';
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      title={title}
      aria-label={title}
      className={`w-10 h-10 sm:w-11 sm:h-11 shrink-0 flex items-center justify-center rounded-md transition-all duration-200 ${
        disabled
          ? 'text-text-secondary/40 cursor-not-allowed'
          : active
            ? activeClasses
            : 'text-text-secondary hover:text-text-primary hover:bg-text-secondary/10'
      } ${className}`}
    >
      {children}
    </button>
  );
};

// --- Squad token (Home / Away / Ball). Same three-way duplication the old
// floating rail had, collapsed now that they live in the toolbar.
interface SquadButtonProps {
  onClick: () => void;
  title: string;
  tokenClassName: string;
  badgeClassName: string;
  children?: React.ReactNode;
}

const SquadButton: React.FC<SquadButtonProps> = ({ onClick, title, tokenClassName, badgeClassName, children }) => (
  <button
    onClick={onClick}
    title={title}
    aria-label={title}
    className={`relative w-10 h-10 sm:w-11 sm:h-11 shrink-0 rounded-full shadow-lg flex items-center justify-center transition-all duration-200 hover:brightness-110 hover:scale-105 active:scale-95 ${tokenClassName}`}
  >
    {children}
    <span className={`absolute -bottom-0.5 -right-0.5 rounded-full p-0.5 shadow-md ${badgeClassName}`}>
      <svg className="w-2.5 h-2.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" />
      </svg>
    </span>
  </button>
);

const Separator: React.FC<{ className?: string }> = ({ className = '' }) => (
  <div className={`w-px h-7 sm:h-8 shrink-0 bg-border ${className}`} />
);

const App: React.FC = () => {
  // --- State ---
  // Container size (the canvas area only -- the toolbar is a flex sibling, so
  // this already excludes chrome and the pitch never needs to reserve space).
  const [containerSize, setContainerSize] = useState({ width: 0, height: 0 });

  const [items, setItems] = useState<BoardItem[]>([]);
  const [drawings, setDrawings] = useState<Drawing[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [toolMode, setToolMode] = useState<ToolMode>(ToolMode.SELECT);
  const [drawingColor, setDrawingColor] = useState('#fbbf24');
  const [homeCount, setHomeCount] = useState(1);
  const [awayCount, setAwayCount] = useState(1);
  const [isTrashActive, setIsTrashActive] = useState(false);
  const [isFormationModalOpen, setIsFormationModalOpen] = useState(false);
  // Overflow sheet is a persistent toggle, not a dismiss-on-action popover, so
  // undo/colors stay one tap away while drawing.
  const [isSheetOpen, setIsSheetOpen] = useState(false);
  const [theme, setTheme] = useState<Theme>(() => {
    const initial = resolveInitialTheme();
    // Set synchronously during the initial render, before any child mounts
    // (e.g. TrashZone reads this via getComputedStyle on mount) -- doing this
    // only in the useEffect below would race a Konva child's first paint.
    document.documentElement.setAttribute('data-theme', initial);
    return initial;
  });

  // --- History State ---
  const [history, setHistory] = useState<{ items: BoardItem[], drawings: Drawing[] }[]>([
    { items: [], drawings: [] }
  ]);
  const [historyStep, setHistoryStep] = useState(0);

  // --- Refs ---
  const stageRef = useRef<Konva.Stage>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const boardGroupRef = useRef<Konva.Group>(null);
  const transformerRef = useRef<Konva.Transformer>(null);
  const isDrawing = useRef(false);
  const currentLineId = useRef<string | null>(null);

  // --- Theme ---
  // Side effects (DOM mutation + persistence) live here, not inside the
  // setTheme updater below -- updater functions must stay pure since React
  // may invoke them more than once (StrictMode, concurrent rendering).
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    try {
      localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // best-effort persistence; theme still applies for this session
    }
  }, [theme]);

  const toggleTheme = () => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  };

  // --- Responsive Logic ---
  // ResizeObserver rather than a window resize listener: the canvas also
  // changes size when the overflow sheet opens/closes and when mobile browser
  // chrome shows/hides, neither of which reliably fires a window resize.
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const measure = () => setContainerSize({ width: el.offsetWidth, height: el.offsetHeight });
    measure();

    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // --- History Logic ---
  const addToHistory = (newItems: BoardItem[], newDrawings: Drawing[]) => {
    const newHistory = history.slice(0, historyStep + 1);
    newHistory.push({ items: newItems, drawings: newDrawings });
    setHistory(newHistory);
    setHistoryStep(newHistory.length - 1);
  };

  const handleUndo = () => {
    if (historyStep === 0) return;
    const prevStep = historyStep - 1;
    const content = history[prevStep];
    setItems(content.items);
    setDrawings(content.drawings);
    setHistoryStep(prevStep);
  };

  const handleRedo = () => {
    if (historyStep === history.length - 1) return;
    const nextStep = historyStep + 1;
    const content = history[nextStep];
    setItems(content.items);
    setDrawings(content.drawings);
    setHistoryStep(nextStep);
  };

  // --- Board fit ---
  const { safeScale, boardRotation, boardX, boardY } = computeBoardLayout(
    containerSize.width,
    containerSize.height
  );

  const isCompact = containerSize.width < COMPACT_WIDTH;
  const trashSize = isCompact ? TRASH_SIZE_COMPACT : TRASH_SIZE;
  const trashX = containerSize.width - trashSize - 20;
  const trashY = containerSize.height - trashSize - 20;

  // --- Helpers ---
  const generateId = () => crypto.randomUUID();

  // Convert Screen Point to Virtual Point.
  // Inverting the group's own absolute transform handles translation, scale AND
  // the portrait quarter-turn in one step -- no per-case arithmetic to keep in
  // sync with the layout math above.
  const getVirtualPoint = (stage: Konva.Stage) => {
    const pointer = stage.getPointerPosition();
    const group = boardGroupRef.current;
    if (!pointer || !group) return null;
    return group.getAbsoluteTransform().copy().invert().point(pointer);
  };

  // Trash lives in the unscaled UI layer, so this test is in screen space.
  const isOverTrash = (absPos: { x: number; y: number }) => {
    const buffer = trashSize / 2;
    return (
      absPos.x > trashX - buffer && absPos.x < trashX + trashSize + buffer &&
      absPos.y > trashY - buffer && absPos.y < trashY + trashSize + buffer
    );
  };

  const addItem = (type: ItemType) => {
    let number: number | undefined;

    if (type === ItemType.HOME_PLAYER) {
      number = homeCount;
      setHomeCount(prev => prev < 99 ? prev + 1 : 1);
    } else if (type === ItemType.AWAY_PLAYER) {
      number = awayCount;
      setAwayCount(prev => prev < 99 ? prev + 1 : 1);
    }

    const newItem: BoardItem = {
      id: generateId(),
      type,
      x: VIRTUAL_WIDTH / 2 + (Math.random() * 100 - 50),
      y: VIRTUAL_HEIGHT / 2 + (Math.random() * 100 - 50),
      rotation: 0,
      number
    };
    const newItems = [...items, newItem];
    setItems(newItems);
    addToHistory(newItems, drawings);
    setToolMode(ToolMode.SELECT);
  };

  const applyFormation = (formation: Formation) => {
    const newItems = createFormationItems(formation, VIRTUAL_WIDTH, VIRTUAL_HEIGHT, generateId);
    setItems(newItems);
    setDrawings([]);
    setSelectedId(null);
    setHomeCount(formation.size + 1);
    setAwayCount(formation.size + 1);
    addToHistory(newItems, []);
    setIsFormationModalOpen(false);
  };

  const handleDragEnd = (id: string, e: Konva.KonvaEventObject<DragEvent>) => {
    // Trash Check: Need Absolute Position because Trash is in Screen Space
    if (isOverTrash(e.target.getAbsolutePosition())) {
      setItems(items.filter(i => i.id !== id));
      if (selectedId === id) setSelectedId(null);
      setIsTrashActive(false);
      return;
    }

    // Update state with Virtual Coordinates
    // e.target.x() refers to the position relative to the parent Group (which is
    // scaled and, in portrait, rotated). Konva resolves the parent transform for
    // us, so this stays in the virtual coordinate system either way.
    const newItems = items.map((item) => {
      if (item.id === id) {
        return {
          ...item,
          x: e.target.x(),
          y: e.target.y(),
          rotation: e.target.rotation(),
        };
      }
      return item;
    });
    setItems(newItems);
    addToHistory(newItems, drawings);
    setIsTrashActive(false);
  };

  const handleDragMove = (e: Konva.KonvaEventObject<DragEvent>) => {
    setIsTrashActive(isOverTrash(e.target.getAbsolutePosition()));
  };

  // --- Drawing Logic ---
  const handleStageMouseDown = (e: Konva.KonvaEventObject<MouseEvent | TouchEvent>) => {
    const stage = e.target.getStage();
    if (!stage) return;

    // A second finger landing mid-gesture must not start a stray stroke or
    // clear the selection.
    const touches = (e.evt as TouchEvent).touches;
    if (touches && touches.length > 1) return;

    // Deselect if clicking on empty area (Stage or Pitch background).
    // Pitch tags its grass rect with this name and marks every decorative shape
    // non-listening, so a tap anywhere on the pitch reaches us here.
    const isBackground = e.target === stage || e.target.attrs.name === 'pitch-bg';
    if (isBackground) {
      setSelectedId(null);
    }

    if (toolMode === ToolMode.SELECT) return;

    // Start drawing
    isDrawing.current = true;
    const pos = getVirtualPoint(stage);
    if (!pos) return;

    const id = generateId();
    currentLineId.current = id;

    const newDrawing: Drawing = {
      id,
      tool: toolMode as ToolMode.PEN | ToolMode.ARROW,
      points: [pos.x, pos.y],
      color: drawingColor,
      strokeWidth: 4, // Slightly thicker for visibility
    };

    setDrawings([...drawings, newDrawing]);
  };

  const handleStageMouseMove = (e: Konva.KonvaEventObject<MouseEvent | TouchEvent>) => {
    if (!isDrawing.current || !currentLineId.current) return;

    const stage = e.target.getStage();
    if (!stage) return;
    const point = getVirtualPoint(stage);
    if (!point) return;

    setDrawings((prevDrawings) =>
      prevDrawings.map((layer) => {
        if (layer.id !== currentLineId.current) return layer;

        if (layer.tool === ToolMode.ARROW) {
          // For arrow, we only keep start point and update end point
          return { ...layer, points: [layer.points[0], layer.points[1], point.x, point.y] };
        }

        // For pen, append -- but drop points too close to the previous one, so a
        // touch stroke doesn't accumulate hundreds of redundant vertices.
        const last = layer.points.length;
        const dx = point.x - layer.points[last - 2];
        const dy = point.y - layer.points[last - 1];
        if (dx * dx + dy * dy < MIN_POINT_DISTANCE * MIN_POINT_DISTANCE) return layer;

        return { ...layer, points: [...layer.points, point.x, point.y] };
      })
    );
  };

  const handleStageMouseUp = () => {
    if (isDrawing.current) {
      isDrawing.current = false;
      currentLineId.current = null;
      addToHistory(items, drawings); // Save state after drawing finishes
    }
  };

  // --- Transformer Sync ---
  useEffect(() => {
    if (selectedId && transformerRef.current && stageRef.current) {
      // We look for the node inside the stage.
      // Since we are scaling the Group, not the Stage, finding by ID works fine.
      const selectedNode = stageRef.current.findOne('.' + selectedId);
      if (selectedNode) {
        transformerRef.current.nodes([selectedNode]);
        transformerRef.current.getLayer()?.batchDraw();
      } else {
        transformerRef.current.nodes([]);
      }
    }
  }, [selectedId, items]);

  // --- Toolbar clusters ---
  // Defined once and rendered in two places (inline in the bar on large screens,
  // inside the overflow sheet below that) so the tiering never duplicates JSX.
  const undoRedoControls = (
    <div className="flex items-center gap-0.5 bg-text-secondary/5 rounded-md p-0.5 border border-border">
      <ToolbarButton onClick={handleUndo} title="Undo" disabled={historyStep === 0}>
        <Undo2 size={20} />
      </ToolbarButton>
      <ToolbarButton onClick={handleRedo} title="Redo" disabled={historyStep === history.length - 1}>
        <Redo2 size={20} />
      </ToolbarButton>
    </div>
  );

  const secondaryControls = (
    <>
      {/* Color Picker */}
      <div className="flex items-center gap-2 px-2 py-1.5 bg-text-secondary/5 rounded-md border border-border">
        {['#fbbf24', '#ef4444', '#3b82f6', '#ffffff'].map(c => (
          <button
            key={c}
            onClick={() => setDrawingColor(c)}
            className={`w-7 h-7 rounded-full transition-all duration-300 ${drawingColor === c ? 'scale-125 ring-2 ring-white ring-offset-2 ring-offset-surface shadow-lg' : 'hover:scale-110 opacity-70 hover:opacity-100'}`}
            style={{ backgroundColor: c, boxShadow: drawingColor === c ? `0 0 10px ${c}` : 'none' }}
            title={`Color: ${c}`}
            aria-label={`Color: ${c}`}
          />
        ))}
      </div>

      <div className="flex items-center gap-1">
        <ToolbarButton onClick={() => setDrawings([])} title="Clear Drawings">
          <Eraser size={20} />
        </ToolbarButton>
        <ToolbarButton onClick={() => { setItems([]); setDrawings([]); setHomeCount(1); setAwayCount(1); }} title="Reset Board">
          <RotateCcw size={20} />
        </ToolbarButton>

        <Separator className="mx-1" />

        <ToolbarButton onClick={toggleTheme} title={theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}>
          {theme === 'dark' ? <Sun size={20} /> : <Moon size={20} />}
        </ToolbarButton>
      </div>
    </>
  );

  return (
    // Safe-area insets go on the root, not the canvas container -- offsetWidth
    // includes padding, which would desync the Stage size from its content box.
    <div className="flex flex-col h-full bg-app-bg font-body pl-[env(safe-area-inset-left)] pr-[env(safe-area-inset-right)]">

      {/* --- Canvas Area (flex-1: takes whatever the chrome below leaves) --- */}
      <div ref={containerRef} className="flex-1 min-h-0 bg-app-bg relative touch-none cursor-crosshair">
        <Stage
          ref={stageRef}
          width={containerSize.width}
          height={containerSize.height}
          onMouseDown={handleStageMouseDown}
          onMouseMove={handleStageMouseMove}
          onMouseUp={handleStageMouseUp}
          onTouchStart={handleStageMouseDown}
          onTouchMove={handleStageMouseMove}
          onTouchEnd={handleStageMouseUp}
          // iOS fires touchcancel on interruption (incoming call, gesture
          // takeover); without this the stroke never terminates.
          onTouchCancel={handleStageMouseUp}
        >
          {/*
              Game World Group
              This group contains the pitch, players, and drawings.
              It is scaled, positioned and (in portrait) rotated to fit the screen.
          */}
          <Layer>
            <Group
              ref={boardGroupRef}
              x={boardX}
              y={boardY}
              rotation={boardRotation}
              scaleX={safeScale}
              scaleY={safeScale}
            >
              {/* Background used for click detection */}
              <Pitch width={VIRTUAL_WIDTH} height={VIRTUAL_HEIGHT} />

              {/* Drawings */}
              {drawings.map((line) => (
                line.tool === ToolMode.ARROW ? (
                  <Arrow
                    key={line.id}
                    points={line.points}
                    stroke={line.color}
                    strokeWidth={line.strokeWidth}
                    fill={line.color}
                    pointerLength={15}
                    pointerWidth={15}
                    tension={0}
                    lineCap="round"
                    lineJoin="round"
                  />
                ) : (
                  <Line
                    key={line.id}
                    points={line.points}
                    stroke={line.color}
                    strokeWidth={line.strokeWidth}
                    tension={0.5}
                    lineCap="round"
                    lineJoin="round"
                  />
                )
              ))}

              {/* Players */}
              {items.map((item) => (
                <Group
                  key={item.id}
                  name={item.id} // Used for Transformer finding
                >
                  <PlayerNode
                    item={item}
                    isSelected={item.id === selectedId}
                    onSelect={() => {
                      if (toolMode === ToolMode.SELECT) {
                        setSelectedId(item.id);
                      }
                    }}
                    onDragEnd={(e) => handleDragEnd(item.id, e)}
                    onDragMove={handleDragMove}
                    toolMode={toolMode}
                    scale={safeScale}
                    boardRotation={boardRotation}
                  />
                </Group>
              ))}

              {/* Transformer lives inside the scaled group, so anchor sizes are
                  in virtual units -- divide by the scale to keep them a fixed,
                  touchable size on screen. */}
              <Transformer
                ref={transformerRef}
                boundBoxFunc={(oldBox, newBox) => {
                  if (newBox.width < 5 || newBox.height < 5) return oldBox;
                  return newBox;
                }}
                enabledAnchors={['top-left', 'top-right', 'bottom-left', 'bottom-right']}
                rotateEnabled={true}
                resizeEnabled={false} // Keep players constant size
                anchorSize={MIN_TOUCH_RADIUS / safeScale}
                rotateAnchorOffset={30 / safeScale}
              />
            </Group>
          </Layer>

          {/* UI Layer (Unscaled, Screen Coordinates) */}
          <Layer>
            <TrashZone
              x={trashX}
              y={trashY}
              width={trashSize}
              height={trashSize}
              isActive={isTrashActive}
            />
          </Layer>

        </Stage>

        {/* Helper Overlay */}
        {items.length === 0 && (
          <div className="absolute inset-0 flex items-center justify-center pointer-events-none p-4">
            <div className="max-w-[min(90%,22rem)] bg-surface/80 text-text-primary p-4 rounded-lg backdrop-blur-md border border-border shadow-2xl">
              <p className="text-center font-display font-bold text-base sm:text-lg">Add players to begin</p>
              <p className="text-center text-xs sm:text-sm text-text-secondary mt-2">Tap Home, Away, or Ball below — or open Formations for an instant lineup.</p>
            </div>
          </div>
        )}
      </div>

      {/* --- Bottom chrome (thumb zone). A flex sibling rather than an overlay,
              so the canvas above is never covered and re-fits automatically when
              the sheet opens. --- */}
      <div className="shrink-0 flex flex-col items-center gap-2 px-2 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))]">

        {/* Overflow sheet: everything that doesn't fit the primary bar. */}
        {isSheetOpen && (
          <div className="lg:hidden flex flex-wrap items-center justify-center gap-2 px-3 py-2 bg-surface/90 backdrop-blur-xl border border-border rounded-lg shadow-2xl shadow-black/50">
            {/* Undo/redo is in the bar itself from sm up. */}
            <div className="sm:hidden">{undoRedoControls}</div>
            {secondaryControls}
          </div>
        )}

        {/* Primary bar */}
        <div className="flex items-center gap-0.5 sm:gap-2 lg:gap-3 px-1.5 sm:px-2 py-1 sm:py-1.5 bg-surface/90 backdrop-blur-xl border border-border rounded-lg shadow-2xl shadow-black/50">

          {/* Brand -- decoration, and ~118px of it, so desktop only */}
          <div className="hidden lg:flex items-center gap-2 px-3 py-1.5 mr-1">
            <div className="w-2 h-2 rounded-full bg-accent-fill"></div>
            <span className="font-display text-sm font-bold tracking-wider text-accent-text uppercase">Tactics</span>
          </div>

          <Separator className="hidden lg:block" />

          {/* Squad (was a separate floating rail that collided with this bar) */}
          <div className="flex items-center gap-1 sm:gap-1.5">
            <SquadButton
              onClick={() => addItem(ItemType.HOME_PLAYER)}
              title="Add Home Player"
              tokenClassName="bg-home border-2 border-white/30"
              badgeClassName="bg-white text-home"
            >
              <span className="font-display font-bold text-white text-base sm:text-lg drop-shadow-md">{homeCount}</span>
            </SquadButton>

            <SquadButton
              onClick={() => addItem(ItemType.AWAY_PLAYER)}
              title="Add Away Player"
              tokenClassName="bg-away border-2 border-white/30"
              badgeClassName="bg-white text-away"
            >
              <span className="font-display font-bold text-white text-base sm:text-lg drop-shadow-md">{awayCount}</span>
            </SquadButton>

            {/* The token IS the ball -- at 40px an inner circle inside the
                button's own border just reads as a heavy double ring. */}
            <SquadButton
              onClick={() => addItem(ItemType.BALL)}
              title="Add Ball"
              tokenClassName="bg-neutral border-[3px] border-slate-900"
              badgeClassName="bg-accent-fill text-app-bg"
            />
          </div>

          <Separator />

          {/* Main Tools Group */}
          <div className="flex items-center gap-0.5 sm:gap-1 bg-text-secondary/5 p-0.5 sm:p-1 rounded-md border border-border">
            <ToolbarButton onClick={() => setToolMode(ToolMode.SELECT)} title="Select & Move" active={toolMode === ToolMode.SELECT} variant="accent">
              <MousePointer2 size={20} />
            </ToolbarButton>
            <ToolbarButton onClick={() => setToolMode(ToolMode.PEN)} title="Freehand Draw" active={toolMode === ToolMode.PEN} variant="accent">
              <Pen size={20} />
            </ToolbarButton>
            <ToolbarButton onClick={() => setToolMode(ToolMode.ARROW)} title="Draw Arrow" active={toolMode === ToolMode.ARROW} variant="accent">
              <Move size={20} />
            </ToolbarButton>
          </div>

          <Separator />

          {/* Formations */}
          <ToolbarButton onClick={() => setIsFormationModalOpen(true)} title="Formations">
            <LayoutTemplate size={20} />
          </ToolbarButton>

          {/* Undo/redo: bar from sm up, overflow sheet below that */}
          <div className="hidden sm:flex items-center">
            <Separator className="mr-2" />
            {undoRedoControls}
          </div>

          {/* Everything else inline once there's room for it */}
          <div className="hidden lg:flex items-center gap-3">
            <Separator />
            {secondaryControls}
          </div>

          {/* Overflow toggle */}
          <ToolbarButton
            onClick={() => setIsSheetOpen(prev => !prev)}
            title={isSheetOpen ? 'Hide more tools' : 'More tools'}
            active={isSheetOpen}
            className="lg:hidden"
          >
            <MoreHorizontal size={20} />
          </ToolbarButton>
        </div>
      </div>

      <FormationModal
        isOpen={isFormationModalOpen}
        onClose={() => setIsFormationModalOpen(false)}
        onApply={applyFormation}
        hasContent={shouldConfirmReplace(items, drawings)}
      />
    </div>
  );
};

export default App;
