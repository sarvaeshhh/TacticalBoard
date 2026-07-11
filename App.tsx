import React, { useState, useRef, useEffect } from 'react';
import { Stage, Layer, Transformer, Line, Arrow, Group } from 'react-konva';
import Konva from 'konva';
import { MousePointer2, Pen, Move, RotateCcw, Eraser, Undo2, Redo2, LayoutTemplate, Sun, Moon } from 'lucide-react';
import { Pitch } from './components/Pitch';
import { PlayerNode } from './components/PlayerNode';
import { TrashZone } from './components/TrashZone';
import { FormationModal } from './components/FormationModal';
import { BoardItem, ItemType, ToolMode, Drawing } from './types';
import { Formation, createFormationItems } from './formations';
import './global.css';

// Virtual Board Resolution (Logic coordinates)
// Standard Pitch Ratio approx 105:68. We use a high resolution for clarity.
const VIRTUAL_WIDTH = 1050;
const VIRTUAL_HEIGHT = 680;
const TRASH_SIZE = 60;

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

// --- Shared toolbar button, collapses the ~8 near-duplicate button blocks
// that used to be hand-styled individually (active/inactive/disabled states).
interface ToolbarButtonProps {
  onClick: () => void;
  title: string;
  active?: boolean;
  disabled?: boolean;
  variant?: 'default' | 'accent';
  children: React.ReactNode;
}

const ToolbarButton: React.FC<ToolbarButtonProps> = ({ onClick, title, active, disabled, variant = 'default', children }) => {
  const activeClasses = variant === 'accent'
    ? 'bg-accent-fill text-app-bg shadow-lg'
    : 'bg-accent-fill/15 text-accent-text';
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      title={title}
      className={`w-11 h-11 flex items-center justify-center rounded-md transition-all duration-200 ${
        disabled
          ? 'text-text-secondary/40 cursor-not-allowed'
          : active
            ? activeClasses
            : 'text-text-secondary hover:text-text-primary hover:bg-text-secondary/10'
      }`}
    >
      {children}
    </button>
  );
};

const App: React.FC = () => {
  // --- State ---
  // Container size (Window/Viewport)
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

  // --- Orientation Lock and Responsive Logic ---
  useEffect(() => {
    const handleResize = () => {
      if (containerRef.current) {
        setContainerSize({
          width: containerRef.current.offsetWidth,
          height: containerRef.current.offsetHeight
        });
      }

      // Check if we're in portrait and lock to landscape if possible
      if (window.innerWidth < window.innerHeight && window.screen && window.screen.orientation) {
        // Attempt to lock to landscape if currently in portrait
        window.screen.orientation.lock('landscape').catch(() => {
          // If landscape lock fails, try alternatives
          window.screen.orientation.lock('landscape-primary').catch(() => {
            window.screen.orientation.lock('landscape-secondary').catch(() => {
              console.warn('Screen orientation lock not supported or permission denied');
            });
          });
        });
      }
    };

    window.addEventListener('resize', handleResize);
    handleResize(); // Init

    return () => window.removeEventListener('resize', handleResize);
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


  // Calculate Scale Factor to fit the VIRTUAL board into the CONTAINER
  // We want 'contain' behavior (show whole pitch) with padding for mobile
  const scale = Math.min(
    containerSize.width / VIRTUAL_WIDTH,
    containerSize.height / VIRTUAL_HEIGHT
  ) * 0.95; // Small padding to ensure full visibility
  // Fallback to avoid division by zero issues
  const safeScale = scale || 0.1;

  // Center the board
  const boardX = Math.max(0, (containerSize.width - VIRTUAL_WIDTH * safeScale) / 2);
  const boardY = Math.max(0, (containerSize.height - VIRTUAL_HEIGHT * safeScale) / 2);

  // --- Helpers ---
  const generateId = () => crypto.randomUUID();

  // Convert Screen Point to Virtual Point
  const getVirtualPoint = (stage: Konva.Stage) => {
    const pointer = stage.getPointerPosition();
    if (!pointer) return null;
    return {
      x: (pointer.x - boardX) / safeScale,
      y: (pointer.y - boardY) / safeScale
    };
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
    const absPos = e.target.getAbsolutePosition();
    const trashX = containerSize.width - TRASH_SIZE - 20;
    const trashY = containerSize.height - TRASH_SIZE - 20;

    // Check intersection with Trash Icon in Screen Space (with buffer)
    if (
      absPos.x > trashX - 30 && absPos.x < trashX + TRASH_SIZE + 30 &&
      absPos.y > trashY - 30 && absPos.y < trashY + TRASH_SIZE + 30
    ) {
      setItems(items.filter(i => i.id !== id));
      if (selectedId === id) setSelectedId(null);
      setIsTrashActive(false);
      return;
    }

    // Update state with Virtual Coordinates
    // e.target.x() refers to the position relative to the parent Group (which is scaled).
    // This matches our virtual coordinate system perfectly.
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
    const absPos = e.target.getAbsolutePosition();
    const trashX = containerSize.width - TRASH_SIZE - 20;
    const trashY = containerSize.height - TRASH_SIZE - 20;

    if (
      absPos.x > trashX - 30 && absPos.x < trashX + TRASH_SIZE + 30 &&
      absPos.y > trashY - 30 && absPos.y < trashY + TRASH_SIZE + 30
    ) {
      setIsTrashActive(true);
    } else {
      setIsTrashActive(false);
    }
  }

  // --- Drawing Logic ---
  const handleStageMouseDown = (e: Konva.KonvaEventObject<MouseEvent | TouchEvent>) => {
    const stage = e.target.getStage();
    if (!stage) return;

    // Deselect if clicking on empty area (Stage or Pitch background)
    // We check if the target has a name 'pitch-bg' or if it is the stage itself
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
        if (layer.id === currentLineId.current) {
          if (layer.tool === ToolMode.ARROW) {
            // For arrow, we only keep start point and update end point
            return { ...layer, points: [layer.points[0], layer.points[1], point.x, point.y] };
          } else {
            // For pen, we append points
            return { ...layer, points: [...layer.points, point.x, point.y] };
          }
        }
        return layer;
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

  return (
    <div className="flex flex-col h-full bg-app-bg font-body">
      {/* --- Main Content --- */}
      <div className="flex-1 flex overflow-hidden relative">

        {/* Floating Sidebar for Players (bottom-left, thumb zone) */}
        <div className="absolute left-3 bottom-3 z-40 flex flex-col space-y-3 bg-surface/90 backdrop-blur-xl p-3 rounded-lg border border-border shadow-2xl shadow-black/50 max-h-[70vh] overflow-y-auto">
          {/* Section Label */}
          <div className="text-[11px] font-display font-semibold text-text-secondary uppercase tracking-widest text-center px-2">Squad</div>

          {/* Home Player Button */}
          <div className="relative group">
            <button
              onClick={() => addItem(ItemType.HOME_PLAYER)}
              className="w-16 h-16 rounded-full bg-home hover:brightness-110 shadow-lg flex items-center justify-center border-2 border-white/30 relative transition-all duration-200 hover:scale-105 active:scale-95"
            >
              <span className="font-display font-bold text-white text-xl drop-shadow-md">{homeCount}</span>
              <div className="absolute -bottom-1 -right-1 bg-white rounded-full p-1 shadow-md">
                <svg className="w-3.5 h-3.5 text-home" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" />
                </svg>
              </div>
            </button>
            <div className="absolute left-full ml-2 bottom-1/2 translate-y-1/2 bg-surface text-text-primary text-xs px-2 py-1 rounded-sm whitespace-nowrap opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none shadow-lg border border-border hidden md:block">
              Add Home Player
            </div>
          </div>

          {/* Away Player Button */}
          <div className="relative group">
            <button
              onClick={() => addItem(ItemType.AWAY_PLAYER)}
              className="w-16 h-16 rounded-full bg-away hover:brightness-110 shadow-lg flex items-center justify-center border-2 border-white/30 relative transition-all duration-200 hover:scale-105 active:scale-95"
            >
              <span className="font-display font-bold text-white text-xl drop-shadow-md">{awayCount}</span>
              <div className="absolute -bottom-1 -right-1 bg-white rounded-full p-1 shadow-md">
                <svg className="w-3.5 h-3.5 text-away" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" />
                </svg>
              </div>
            </button>
            <div className="absolute left-full ml-2 bottom-1/2 translate-y-1/2 bg-surface text-text-primary text-xs px-2 py-1 rounded-sm whitespace-nowrap opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none shadow-lg border border-border hidden md:block">
              Add Away Player
            </div>
          </div>

          {/* Divider */}
          <div className="h-px bg-border my-1"></div>

          {/* Ball Button */}
          <div className="relative group">
            <button
              onClick={() => addItem(ItemType.BALL)}
              className="w-16 h-16 rounded-full bg-neutral hover:bg-slate-100 shadow-lg flex items-center justify-center border-2 border-slate-900 relative transition-all duration-200 hover:scale-105 active:scale-95 hover:shadow-xl"
            >
              {/* Ball with exact same appearance as on pitch */}
              <div className="w-11 h-11 rounded-full border-[3px] border-black relative">
                <div className="absolute inset-0 bg-white"></div>
              </div>
              <div className="absolute -bottom-1 -right-1 bg-accent-fill rounded-full p-1 shadow-md">
                <svg className="w-3.5 h-3.5 text-app-bg" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" />
                </svg>
              </div>
            </button>
            <div className="absolute left-full ml-2 bottom-1/2 translate-y-1/2 bg-surface text-text-primary text-xs px-2 py-1 rounded-sm whitespace-nowrap opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none shadow-lg border border-border hidden md:block">
              Add Ball
            </div>
          </div>
        </div>

        {/* Canvas Area */}
        <div ref={containerRef} className="flex-1 bg-app-bg relative touch-none cursor-crosshair">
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
          >
            {/*
                Game World Group
                This group contains the pitch, players, and drawings.
                It is scaled and positioned to fit the screen.
            */}
            <Layer>
              <Group
                x={boardX}
                y={boardY}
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
                    />
                  </Group>
                ))}

                {/* Transformer acts on nodes inside this group, so it inherits the scale automatically?
                        Konva Transformer usually attaches to the node. If the node is scaled, transformer handles it.
                    */}
                <Transformer
                  ref={transformerRef}
                  boundBoxFunc={(oldBox, newBox) => {
                    if (newBox.width < 5 || newBox.height < 5) return oldBox;
                    return newBox;
                  }}
                  enabledAnchors={['top-left', 'top-right', 'bottom-left', 'bottom-right']}
                  rotateEnabled={true}
                  resizeEnabled={false} // Keep players constant size
                  anchorSize={10}
                />
              </Group>
            </Layer>

            {/* UI Layer (Unscaled, Screen Coordinates) */}
            <Layer>
              <TrashZone
                x={containerSize.width - TRASH_SIZE - 20}
                y={containerSize.height - TRASH_SIZE - 20}
                width={TRASH_SIZE}
                height={TRASH_SIZE}
                isActive={isTrashActive}
              />
            </Layer>

          </Stage>

          {/* Helper Overlay */}
          {items.length === 0 && (
            <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
              <div className="bg-surface/80 text-text-primary p-4 rounded-lg backdrop-blur-md border border-border shadow-2xl">
                <p className="text-center font-display font-bold text-lg">Add players to begin</p>
                <p className="text-center text-sm text-text-secondary mt-2">Tap Home, Away, or Ball below — or open Formations for an instant lineup.</p>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* --- Floating Bottom Bar (thumb zone) --- */}
      <div className="absolute bottom-2 left-1/2 -translate-x-1/2 z-50 flex items-center gap-1.5 md:gap-3 px-2 py-1 md:py-2 bg-surface/90 backdrop-blur-xl border border-border rounded-lg shadow-2xl shadow-black/50 max-w-[95vw] overflow-x-auto no-scrollbar">

        {/* Brand */}
        <div className="flex items-center gap-2 px-3 py-1.5 mr-1">
          <div className="w-2 h-2 rounded-full bg-accent-fill"></div>
          <span className="font-display text-sm font-bold tracking-wider text-accent-text uppercase">Tactics</span>
        </div>

        {/* Separator */}
        <div className="w-px h-8 bg-border mx-1"></div>

        {/* Main Tools Group */}
        <div className="flex items-center gap-1 bg-text-secondary/5 p-1 rounded-md border border-border">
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

        {/* Separator */}
        <div className="w-px h-8 bg-border mx-1"></div>

        {/* Formations */}
        <ToolbarButton onClick={() => setIsFormationModalOpen(true)} title="Formations">
          <LayoutTemplate size={20} />
        </ToolbarButton>

        {/* Separator */}
        <div className="w-px h-8 bg-border mx-1"></div>

        {/* Color Picker */}
        <div className="flex items-center gap-2 px-2 py-1.5 bg-text-secondary/5 rounded-md border border-border">
          {['#fbbf24', '#ef4444', '#3b82f6', '#ffffff'].map(c => (
            <button
              key={c}
              onClick={() => setDrawingColor(c)}
              className={`w-7 h-7 rounded-full transition-all duration-300 ${drawingColor === c ? 'scale-125 ring-2 ring-white ring-offset-2 ring-offset-surface shadow-lg' : 'hover:scale-110 opacity-70 hover:opacity-100'}`}
              style={{ backgroundColor: c, boxShadow: drawingColor === c ? `0 0 10px ${c}` : 'none' }}
              title={`Color: ${c}`}
            />
          ))}
        </div>

        {/* Separator */}
        <div className="w-px h-8 bg-border mx-1"></div>

        {/* Actions */}
        <div className="flex items-center gap-1">
          {/* Undo / Redo */}
          <div className="flex items-center gap-0.5 mr-2 bg-text-secondary/5 rounded-md p-0.5 border border-border">
            <ToolbarButton onClick={handleUndo} title="Undo" disabled={historyStep === 0}>
              <Undo2 size={20} />
            </ToolbarButton>
            <ToolbarButton onClick={handleRedo} title="Redo" disabled={historyStep === history.length - 1}>
              <Redo2 size={20} />
            </ToolbarButton>
          </div>

          <ToolbarButton onClick={() => setDrawings([])} title="Clear Drawings">
            <Eraser size={20} />
          </ToolbarButton>
          <ToolbarButton onClick={() => { setItems([]); setDrawings([]); setHomeCount(1); setAwayCount(1); }} title="Reset Board">
            <RotateCcw size={20} />
          </ToolbarButton>

          {/* Separator */}
          <div className="w-px h-8 bg-border mx-1"></div>

          <ToolbarButton onClick={toggleTheme} title={theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}>
            {theme === 'dark' ? <Sun size={20} /> : <Moon size={20} />}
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
