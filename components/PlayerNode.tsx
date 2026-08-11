import React, { useRef } from 'react';
import { Group, Circle, Text, RegularPolygon } from 'react-konva';
import Konva from 'konva';
import { BoardItem, ItemType, ToolMode } from '../types';

// Screen-space touch minimum (44px diameter). A player is only 20 virtual units
// across, which at phone scale renders ~23px -- far too small to grab.
const MIN_TOUCH_RADIUS = 22;

interface PlayerNodeProps {
  item: BoardItem;
  isSelected: boolean;
  onSelect: () => void;
  onDragEnd: (e: Konva.KonvaEventObject<DragEvent>) => void;
  onDragMove: (e: Konva.KonvaEventObject<DragEvent>) => void;
  toolMode: ToolMode;
  /** Current board scale, used to size the hit area in screen pixels. */
  scale: number;
  /** Board rotation in degrees, counter-rotated out of the jersey number. */
  boardRotation: number;
}

export const PlayerNode: React.FC<PlayerNodeProps> = ({
  item,
  isSelected,
  onSelect,
  onDragEnd,
  onDragMove,
  toolMode,
  scale,
  boardRotation,
}) => {
  const shapeRef = useRef<Konva.Group>(null);

  // Colors based on type
  const getFill = () => {
    switch (item.type) {
      case ItemType.HOME_PLAYER: return '#ef4444'; // Red-500
      case ItemType.AWAY_PLAYER: return '#3b82f6'; // Blue-500
      case ItemType.BALL: return '#ffffff';
      default: return '#999';
    }
  };

  const getStroke = () => {
    if (item.type === ItemType.BALL) return '#000000';
    return isSelected ? '#fbbf24' : '#ffffff'; // Amber-400 if selected
  };

  const getRadius = () => {
     if (item.type === ItemType.BALL) return 12; // Virtual units
     return 20; // Virtual units
  }

  const radius = getRadius();
  const fontSize = 18;

  // Grow the hit area (not the visible body) so the token is always at least
  // 44px across on screen, however far down the board is scaled.
  const hitRadius = Math.max(radius, MIN_TOUCH_RADIUS / scale);

  return (
    <>
      <Group
        ref={shapeRef}
        x={item.x}
        y={item.y}
        rotation={item.rotation}
        draggable={toolMode === ToolMode.SELECT}
        onClick={onSelect}
        onTap={onSelect}
        onDragStart={onSelect}
        onDragEnd={onDragEnd}
        onDragMove={onDragMove}
      >
        {/* Invisible touch target. "transparent" is still a fill as far as
            Konva's hit graph is concerned, so this registers hits while
            painting nothing. */}
        <Circle radius={hitRadius} fill="transparent" />

        {/* Direction Indicator (Triangle) -- rotates with the pitch, which is
            what you want: it points somewhere on the field, not on the screen. */}
        {item.type !== ItemType.BALL && (
            <RegularPolygon
                sides={3}
                radius={radius + 6}
                fill="rgba(255,255,255,0.4)"
                y={-(radius + 4)}
                rotation={0}
            />
        )}

        {/* Main Body */}
        <Circle
          radius={radius}
          fill={getFill()}
          stroke={getStroke()}
          strokeWidth={3}
          shadowColor="black"
          shadowBlur={5}
          shadowOpacity={0.3}
          shadowOffsetX={2}
          shadowOffsetY={2}
        />
        
        {/* Jersey Number. Counter-rotated against the board so numbers stay
            upright when the pitch is drawn vertically in portrait -- the text
            box is centred on the origin, so rotating about it stays centred. */}
        {item.number && (
          <Group rotation={-boardRotation} listening={false}>
            <Text
              text={item.number.toString()}
              fontSize={fontSize}
              fontStyle="bold"
              fill="white"
              x={-radius}
              y={-radius}
              width={radius * 2}
              height={radius * 2}
              align="center"
              verticalAlign="middle"
              listening={false}
            />
          </Group>
        )}
      </Group>
    </>
  );
};