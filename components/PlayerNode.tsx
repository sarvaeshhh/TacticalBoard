import React, { useEffect, useRef } from 'react';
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
  /** Committed once a rotate-ring drag ends (mouseup/touchend). */
  onRotateEnd: (id: string, rotation: number) => void;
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
  onRotateEnd,
  toolMode,
  scale,
  boardRotation,
}) => {
  const shapeRef = useRef<Konva.Group>(null);
  // Holds the stage a rotate gesture is in progress on, so we can always tear
  // down its listeners -- on pointerup, or on unmount if the player is
  // deleted (e.g. dragged to trash) mid-rotation.
  const rotatingStageRef = useRef<Konva.Stage | null>(null);

  useEffect(() => {
    return () => {
      rotatingStageRef.current?.off('.rotate');
    };
  }, []);

  // Ring is grabbed anywhere along its circumference and dragged like a dial:
  // rotation tracks the pointer's angle around the player's center directly,
  // no handle to aim for. Konva's own draggable only translates a node's x/y,
  // so this is done by hand -- imperative rotation on shapeRef while
  // dragging (matching how translate-drag already bypasses React until
  // commit), committed to React state only on release.
  const handleRingPointerDown = (e: Konva.KonvaEventObject<MouseEvent | TouchEvent>) => {
    e.cancelBubble = true;
    e.evt.preventDefault();

    const stage = e.target.getStage();
    const parent = e.target.getParent();
    const shape = shapeRef.current;
    if (!stage || !parent || !shape) return;

    rotatingStageRef.current = stage;

    const applyRotation = () => {
      const pos = parent.getRelativePointerPosition();
      if (!pos) return;
      const dx = pos.x - item.x;
      const dy = pos.y - item.y;
      // 0deg = triangle points up (-y); Konva rotation is clockwise-positive.
      const deg = ((Math.atan2(dy, dx) * 180) / Math.PI + 90 + 360) % 360;
      shape.rotation(deg);
      shape.getLayer()?.batchDraw();
    };

    applyRotation();
    stage.on('mousemove.rotate touchmove.rotate', applyRotation);
    stage.on('mouseup.rotate touchend.rotate', () => {
      stage.off('.rotate');
      rotatingStageRef.current = null;
      onRotateEnd(item.id, shape.rotation());
    });
  };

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

  // Rotate ring sits outside the body's own touch target with a real gap
  // (RING_GAP), not just tangent to it -- Konva's hit canvas is rasterized,
  // so a mathematically-tangent boundary is ambiguous at the pixel level and
  // a dead-center drag can land on the wrong shape.
  const ringHitWidth = Math.max(16, MIN_TOUCH_RADIUS / scale);
  const RING_GAP = 8;
  const ringRadius = hitRadius + ringHitWidth / 2 + RING_GAP;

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

      {/* Rotate ring -- a sibling of the draggable Group, not a child, so a
          mousedown here doesn't get swallowed by the Group's own draggable
          drag-start. Grabbing anywhere on the band spins the player like a
          dial. Balls don't face anywhere. */}
      {isSelected && item.type !== ItemType.BALL && toolMode === ToolMode.SELECT && (
        <Circle
          x={item.x}
          y={item.y}
          radius={ringRadius}
          stroke="#fbbf24"
          strokeWidth={2}
          dash={[4, 4]}
          opacity={0.8}
          // Konva's hit canvas fills the whole disc by default regardless of
          // whether `fill` is set (fillEnabled defaults to true) -- without
          // this the ring's invisible fill blankets the body underneath, so
          // every drag on the player hits the ring instead of the body.
          fillEnabled={false}
          hitStrokeWidth={ringHitWidth}
          onMouseDown={handleRingPointerDown}
          onTouchStart={handleRingPointerDown}
        />
      )}
    </>
  );
};
