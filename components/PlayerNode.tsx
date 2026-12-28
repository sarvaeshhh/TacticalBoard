import React, { useEffect, useLayoutEffect, useRef } from 'react';
import { Group, Circle, Text, RegularPolygon } from 'react-konva';
import Konva from 'konva';
import { BoardItem, ItemType, ToolMode } from '../types';

// Screen-space touch minimum (44px diameter). A player is only 20 virtual units
// across, which at phone scale renders ~23px -- far too small to grab.
export const MIN_TOUCH_RADIUS = 22;

interface PlayerNodeProps {
  item: BoardItem;
  isSelected: boolean;
  onSelect: () => void;
  onDragStart: () => void;
  onDragEnd: (e: Konva.KonvaEventObject<DragEvent>) => void;
  onDragMove: (e: Konva.KonvaEventObject<DragEvent>) => void;
  /** Committed once a rotate-ring drag ends (mouseup/touchend). */
  onRotateEnd: (id: string, rotation: number) => void;
  toolMode: ToolMode;
  /** Current board scale, used to size the hit area in screen pixels. */
  scale: number;
  /** Board rotation in degrees, counter-rotated out of the token so it stays upright. */
  boardRotation: number;
}

export const PlayerNode: React.FC<PlayerNodeProps> = ({
  item,
  isSelected,
  onSelect,
  onDragStart,
  onDragEnd,
  onDragMove,
  onRotateEnd,
  toolMode,
  scale,
  boardRotation,
}) => {
  const shapeRef = useRef<Konva.Group>(null);
  const facingRef = useRef<Konva.Group>(null);
  const ringRef = useRef<Konva.Circle>(null);
  // Holds the stage a rotate gesture is in progress on, so we can always tear
  // down its listeners -- on pointerup, or on unmount if the player is
  // deleted (e.g. dragged to trash) mid-rotation.
  const rotatingStageRef = useRef<Konva.Stage | null>(null);

  useEffect(() => {
    return () => {
      rotatingStageRef.current?.off('.rotate');
    };
  }, []);

  // The ring is a sibling of the draggable Group, so Konva doesn't carry it
  // along: item.x/y only change when the drag is committed. Follow by hand.
  const syncRing = () => {
    if (shapeRef.current) ringRef.current?.position(shapeRef.current.position());
  };

  // Starting a drag also selects the player, so the ring can mount when the
  // token has already left item.x/y.
  useLayoutEffect(syncRing, [isSelected, toolMode]);

  // Ring is grabbed anywhere along its circumference and dragged like a dial:
  // rotation tracks the pointer's angle around the player's center directly,
  // no handle to aim for. Konva's own draggable only translates a node's x/y,
  // so this is done by hand -- imperative rotation on facingRef while
  // dragging (matching how translate-drag already bypasses React until
  // commit), committed to React state only on release.
  const handleRingPointerDown = (e: Konva.KonvaEventObject<MouseEvent | TouchEvent>) => {
    e.cancelBubble = true;
    e.evt.preventDefault();

    const stage = e.target.getStage();
    const parent = e.target.getParent();
    const facing = facingRef.current;
    if (!stage || !parent || !facing) return;

    rotatingStageRef.current = stage;
    let rotation = item.rotation;

    const applyRotation = () => {
      const pos = parent.getRelativePointerPosition();
      if (!pos) return;
      const dx = pos.x - item.x;
      const dy = pos.y - item.y;
      // 0deg = triangle points up (-y); Konva rotation is clockwise-positive.
      rotation = ((Math.atan2(dy, dx) * 180) / Math.PI + 90 + 360) % 360;
      facing.rotation(rotation + boardRotation);
      facing.getLayer()?.batchDraw();
    };

    applyRotation();
    stage.on('mousemove.rotate touchmove.rotate', applyRotation);
    stage.on('mouseup.rotate touchend.rotate', () => {
      stage.off('.rotate');
      rotatingStageRef.current = null;
      onRotateEnd(item.id, rotation);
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
        // Cancels the board's quarter-turn, so everything in here is upright on
        // screen. Only the direction indicator below turns with the player.
        rotation={-boardRotation}
        draggable={toolMode === ToolMode.SELECT}
        onClick={onSelect}
        onTap={onSelect}
        onDragStart={() => {
          onSelect();
          onDragStart();
        }}
        onDragEnd={onDragEnd}
        onDragMove={(e) => {
          syncRing();
          onDragMove(e);
        }}
      >
        {/* Invisible touch target. "transparent" is still a fill as far as
            Konva's hit graph is concerned, so this registers hits while
            painting nothing. */}
        <Circle radius={hitRadius} fill="transparent" />

        {/* Direction Indicator (Triangle) -- rotates with the pitch, which is
            what you want: it points somewhere on the field, not on the screen. */}
        {item.type !== ItemType.BALL && (
          <Group ref={facingRef} rotation={item.rotation + boardRotation}>
            <RegularPolygon
              sides={3}
              radius={radius + 6}
              fill="rgba(255,255,255,0.4)"
              y={-(radius + 4)}
            />
          </Group>
        )}

        {/* Drop shadow, faked with a plain circle. Don't use Konva's shadow*
            props here: on a shape with both fill and stroke they make Konva
            copy a full-stage buffer canvas per player, per frame, which is
            what made dragging lag on phones. */}
        <Circle radius={radius + 2.5} x={1.5} y={1.5} fill="rgba(0,0,0,0.2)" listening={false} />

        {/* Main Body */}
        <Circle
          radius={radius}
          fill={getFill()}
          stroke={getStroke()}
          strokeWidth={3}
        />

        {/* Jersey Number */}
        {item.number && (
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
        )}
      </Group>

      {/* Rotate ring -- a sibling of the draggable Group, not a child, so a
          mousedown here doesn't get swallowed by the Group's own draggable
          drag-start. Grabbing anywhere on the band spins the player like a
          dial. Balls don't face anywhere. */}
      {isSelected && item.type !== ItemType.BALL && toolMode === ToolMode.SELECT && (
        <Circle
          ref={ringRef}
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
