import React, { useEffect, useState } from 'react';
import { Rect, Group } from 'react-konva';

// Simple trash icon as base64 or shape
// We will use a shape group for simplicity and reliability without external assets

interface TrashZoneProps {
    x: number;
    y: number;
    width: number;
    height: number;
    isActive: boolean;
    /** A player is selected, so tapping the trash will delete it. */
    canTap: boolean;
    onTap: () => void;
}

interface TrashColors {
    idleFill: string;
    activeFill: string;
    activeBorder: string;
    icon: string;
}

// Konva shapes take colors as JS props, not CSS -- they don't see the
// [data-theme] CSS variable cascade the way DOM elements do. Read the
// resolved values and re-read them whenever the theme attribute flips.
function readTrashColors(): TrashColors {
    const styles = getComputedStyle(document.documentElement);
    return {
        idleFill: styles.getPropertyValue('--color-trash-idle-fill').trim() || 'rgba(0,0,0,0.2)',
        activeFill: styles.getPropertyValue('--color-trash-active-fill').trim() || 'rgba(239, 68, 68, 0.5)',
        activeBorder: styles.getPropertyValue('--color-trash-active-border').trim() || 'red',
        icon: styles.getPropertyValue('--color-trash-icon').trim() || 'white',
    };
}

export const TrashZone: React.FC<TrashZoneProps> = ({ x, y, width, height, isActive, canTap, onTap }) => {
    const [colors, setColors] = useState<TrashColors>(readTrashColors);

    useEffect(() => {
        const update = () => setColors(readTrashColors());
        update();
        const observer = new MutationObserver(update);
        observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
        return () => observer.disconnect();
    }, []);

    return (
        <Group x={x} y={y}>
            <Rect
                width={width}
                height={height}
                fill={isActive ? colors.activeFill : colors.idleFill}
                cornerRadius={10}
                stroke={isActive || canTap ? colors.activeBorder : 'transparent'}
                strokeWidth={2}
                onClick={onTap}
                onTap={onTap}
            />
            {/* Simple Trash Icon shape. Not listening, so a tap always lands on
                the Rect: Konva drops a tap that starts and ends on different shapes. */}
            <Group x={width/2 - 12} y={height/2 - 14} opacity={0.8} listening={false}>
                {/* Lid */}
                <Rect x={2} y={0} width={20} height={4} fill={colors.icon} cornerRadius={2} />
                <Rect x={7} y={-3} width={10} height={3} fill={colors.icon} cornerRadius={1} />
                {/* Bin */}
                <Rect x={4} y={6} width={16} height={20} fill={colors.icon} cornerRadius={2} />
                {/* Lines */}
                <Rect x={8} y={10} width={2} height={12} fill="#ef4444" />
                <Rect x={14} y={10} width={2} height={12} fill="#ef4444" />
            </Group>
        </Group>
    )
}
