import { BoardItem, BoardSnapshot, Drawing, ItemType, ToolMode } from './types';

export const BOARD_STORAGE_KEY = 'tacticalboard:board';

// Bump this when the saved shape changes, so old data can be recognised.
const VERSION = 1;

export const EMPTY_BOARD: BoardSnapshot = { items: [], drawings: [], homeCount: 1, awayCount: 1 };

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;

const isItem = (v: unknown): v is BoardItem =>
  isObject(v) &&
  typeof v.id === 'string' &&
  Object.values(ItemType).includes(v.type as ItemType) &&
  Number.isFinite(v.x) &&
  Number.isFinite(v.y) &&
  Number.isFinite(v.rotation) &&
  (v.number === undefined || Number.isFinite(v.number));

const isDrawing = (v: unknown): v is Drawing =>
  isObject(v) &&
  typeof v.id === 'string' &&
  (v.tool === ToolMode.PEN || v.tool === ToolMode.ARROW) &&
  typeof v.color === 'string' &&
  Number.isFinite(v.strokeWidth) &&
  Array.isArray(v.points) &&
  v.points.length >= 4 &&
  v.points.length % 2 === 0 &&
  v.points.every(Number.isFinite);

const toCount = (v: unknown): number =>
  Number.isInteger(v) && (v as number) >= 1 && (v as number) <= 99 ? (v as number) : 1;

// Stored text can be stale or damaged, so it is checked before the app trusts
// it. One bad entry is dropped rather than costing the user the whole board.
export function parseBoard(text: string | null): BoardSnapshot {
  if (!text) return EMPTY_BOARD;
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return EMPTY_BOARD;
  }
  if (!isObject(data) || data.version !== VERSION) return EMPTY_BOARD;
  return {
    items: Array.isArray(data.items) ? data.items.filter(isItem) : [],
    drawings: Array.isArray(data.drawings) ? data.drawings.filter(isDrawing) : [],
    homeCount: toCount(data.homeCount),
    awayCount: toCount(data.awayCount),
  };
}

export function loadBoard(): BoardSnapshot {
  try {
    return parseBoard(localStorage.getItem(BOARD_STORAGE_KEY));
  } catch {
    // Storage blocked by the browser: start empty.
    return EMPTY_BOARD;
  }
}

export function saveBoard(board: BoardSnapshot): void {
  try {
    localStorage.setItem(BOARD_STORAGE_KEY, JSON.stringify({ version: VERSION, ...board }));
  } catch {
    // Storage blocked or full: the board still works for this session.
  }
}
