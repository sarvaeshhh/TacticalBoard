import { BoardItem, ItemType } from './types';

export type FormationRole = 'GK' | 'DEF' | 'MID' | 'FWD';

export interface FormationSlot {
  xFrac: number; // 0 = own goal line, 0.5 = halfway line
  yFrac: number; // 0 = top touchline, 1 = bottom touchline
  role: FormationRole;
}

export interface Formation {
  id: string;
  size: number; // 3-7, total players per side including GK
  name: string; // e.g. '1-2-1'
  slots: FormationSlot[]; // slots[0] is always GK
}

export const FORMATIONS_BY_SIZE: Record<number, Formation[]> = {
  3: [
    {
      id: 'f3-1-1',
      size: 3,
      name: '1-1',
      slots: [
        { xFrac: 0.08, yFrac: 0.5, role: 'GK' },
        { xFrac: 0.22, yFrac: 0.5, role: 'DEF' },
        { xFrac: 0.42, yFrac: 0.5, role: 'FWD' },
      ],
    },
    {
      id: 'f3-2-up-top',
      size: 3,
      name: '2 Up Top',
      slots: [
        { xFrac: 0.08, yFrac: 0.5, role: 'GK' },
        { xFrac: 0.38, yFrac: 0.32, role: 'FWD' },
        { xFrac: 0.38, yFrac: 0.68, role: 'FWD' },
      ],
    },
  ],
  4: [
    {
      id: 'f4-1-2',
      size: 4,
      name: '1-2',
      slots: [
        { xFrac: 0.08, yFrac: 0.5, role: 'GK' },
        { xFrac: 0.2, yFrac: 0.5, role: 'DEF' },
        { xFrac: 0.4, yFrac: 0.32, role: 'FWD' },
        { xFrac: 0.4, yFrac: 0.68, role: 'FWD' },
      ],
    },
    {
      id: 'f4-2-1',
      size: 4,
      name: '2-1',
      slots: [
        { xFrac: 0.08, yFrac: 0.5, role: 'GK' },
        { xFrac: 0.2, yFrac: 0.32, role: 'DEF' },
        { xFrac: 0.2, yFrac: 0.68, role: 'DEF' },
        { xFrac: 0.42, yFrac: 0.5, role: 'FWD' },
      ],
    },
    {
      id: 'f4-1-1-1',
      size: 4,
      name: '1-1-1',
      slots: [
        { xFrac: 0.08, yFrac: 0.5, role: 'GK' },
        { xFrac: 0.2, yFrac: 0.5, role: 'DEF' },
        { xFrac: 0.32, yFrac: 0.5, role: 'MID' },
        { xFrac: 0.44, yFrac: 0.5, role: 'FWD' },
      ],
    },
  ],
  5: [
    {
      id: 'f5-1-2-1',
      size: 5,
      name: '1-2-1 (Diamond)',
      slots: [
        { xFrac: 0.08, yFrac: 0.5, role: 'GK' },
        { xFrac: 0.2, yFrac: 0.5, role: 'DEF' },
        { xFrac: 0.32, yFrac: 0.32, role: 'MID' },
        { xFrac: 0.32, yFrac: 0.68, role: 'MID' },
        { xFrac: 0.44, yFrac: 0.5, role: 'FWD' },
      ],
    },
    {
      id: 'f5-2-1-1',
      size: 5,
      name: '2-1-1',
      slots: [
        { xFrac: 0.08, yFrac: 0.5, role: 'GK' },
        { xFrac: 0.2, yFrac: 0.32, role: 'DEF' },
        { xFrac: 0.2, yFrac: 0.68, role: 'DEF' },
        { xFrac: 0.34, yFrac: 0.5, role: 'MID' },
        { xFrac: 0.46, yFrac: 0.5, role: 'FWD' },
      ],
    },
    {
      id: 'f5-2-2',
      size: 5,
      name: '2-2',
      slots: [
        { xFrac: 0.08, yFrac: 0.5, role: 'GK' },
        { xFrac: 0.2, yFrac: 0.32, role: 'DEF' },
        { xFrac: 0.2, yFrac: 0.68, role: 'DEF' },
        { xFrac: 0.4, yFrac: 0.32, role: 'FWD' },
        { xFrac: 0.4, yFrac: 0.68, role: 'FWD' },
      ],
    },
  ],
  6: [
    {
      id: 'f6-2-2-1',
      size: 6,
      name: '2-2-1',
      slots: [
        { xFrac: 0.08, yFrac: 0.5, role: 'GK' },
        { xFrac: 0.2, yFrac: 0.32, role: 'DEF' },
        { xFrac: 0.2, yFrac: 0.68, role: 'DEF' },
        { xFrac: 0.32, yFrac: 0.32, role: 'MID' },
        { xFrac: 0.32, yFrac: 0.68, role: 'MID' },
        { xFrac: 0.44, yFrac: 0.5, role: 'FWD' },
      ],
    },
    {
      id: 'f6-1-3-1',
      size: 6,
      name: '1-3-1',
      slots: [
        { xFrac: 0.08, yFrac: 0.5, role: 'GK' },
        { xFrac: 0.2, yFrac: 0.5, role: 'DEF' },
        { xFrac: 0.32, yFrac: 0.2, role: 'MID' },
        { xFrac: 0.32, yFrac: 0.5, role: 'MID' },
        { xFrac: 0.32, yFrac: 0.8, role: 'MID' },
        { xFrac: 0.44, yFrac: 0.5, role: 'FWD' },
      ],
    },
    {
      id: 'f6-3-1-1',
      size: 6,
      name: '3-1-1',
      slots: [
        { xFrac: 0.08, yFrac: 0.5, role: 'GK' },
        { xFrac: 0.2, yFrac: 0.2, role: 'DEF' },
        { xFrac: 0.2, yFrac: 0.5, role: 'DEF' },
        { xFrac: 0.2, yFrac: 0.8, role: 'DEF' },
        { xFrac: 0.34, yFrac: 0.5, role: 'MID' },
        { xFrac: 0.46, yFrac: 0.5, role: 'FWD' },
      ],
    },
  ],
  7: [
    {
      id: 'f7-2-3-1',
      size: 7,
      name: '2-3-1',
      slots: [
        { xFrac: 0.08, yFrac: 0.5, role: 'GK' },
        { xFrac: 0.2, yFrac: 0.32, role: 'DEF' },
        { xFrac: 0.2, yFrac: 0.68, role: 'DEF' },
        { xFrac: 0.32, yFrac: 0.15, role: 'MID' },
        { xFrac: 0.32, yFrac: 0.5, role: 'MID' },
        { xFrac: 0.32, yFrac: 0.85, role: 'MID' },
        { xFrac: 0.44, yFrac: 0.5, role: 'FWD' },
      ],
    },
    {
      id: 'f7-3-2-1',
      size: 7,
      name: '3-2-1',
      slots: [
        { xFrac: 0.08, yFrac: 0.5, role: 'GK' },
        { xFrac: 0.2, yFrac: 0.15, role: 'DEF' },
        { xFrac: 0.2, yFrac: 0.5, role: 'DEF' },
        { xFrac: 0.2, yFrac: 0.85, role: 'DEF' },
        { xFrac: 0.34, yFrac: 0.32, role: 'MID' },
        { xFrac: 0.34, yFrac: 0.68, role: 'MID' },
        { xFrac: 0.46, yFrac: 0.5, role: 'FWD' },
      ],
    },
    {
      id: 'f7-2-2-2',
      size: 7,
      name: '2-2-2',
      slots: [
        { xFrac: 0.08, yFrac: 0.5, role: 'GK' },
        { xFrac: 0.2, yFrac: 0.32, role: 'DEF' },
        { xFrac: 0.2, yFrac: 0.68, role: 'DEF' },
        { xFrac: 0.32, yFrac: 0.32, role: 'MID' },
        { xFrac: 0.32, yFrac: 0.68, role: 'MID' },
        { xFrac: 0.44, yFrac: 0.32, role: 'FWD' },
        { xFrac: 0.44, yFrac: 0.68, role: 'FWD' },
      ],
    },
  ],
};

export const HOME_FACING_ROTATION = 90;
export const AWAY_FACING_ROTATION = 270; // (HOME_FACING_ROTATION + 180) % 360

export function createFormationItems(
  formation: Formation,
  virtualWidth: number,
  virtualHeight: number,
  generateId: () => string
): BoardItem[] {
  const home: BoardItem[] = formation.slots.map((slot, i) => ({
    id: generateId(),
    type: ItemType.HOME_PLAYER,
    x: slot.xFrac * virtualWidth,
    y: slot.yFrac * virtualHeight,
    rotation: HOME_FACING_ROTATION,
    number: i + 1,
  }));

  const away: BoardItem[] = formation.slots.map((slot, i) => ({
    id: generateId(),
    type: ItemType.AWAY_PLAYER,
    x: (1 - slot.xFrac) * virtualWidth,
    y: slot.yFrac * virtualHeight,
    rotation: AWAY_FACING_ROTATION,
    number: i + 1,
  }));

  const ball: BoardItem = {
    id: generateId(),
    type: ItemType.BALL,
    x: virtualWidth / 2,
    y: virtualHeight / 2,
    rotation: 0,
  };

  return [...home, ...away, ball];
}
