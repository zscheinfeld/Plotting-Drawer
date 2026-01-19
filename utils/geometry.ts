
import { Shape, ToolType, FillType, FillMode, ColorEntry, GlobalColor } from '../types';

export const MM_TO_PX = 3.7795275591; // 1mm = 3.7795... px (96 DPI)
export const INCH_TO_MM = 25.4;

export const isPointInPolygon = (px: number, py: number, points: { x: number; y: number }[]) => {
  let isInside = false;
  for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
    if (((points[i].y > py) !== (points[j].y > py)) &&
        (px < (points[j].x - points[i].x) * (py - points[i].y) / (points[j].y - points[i].y) + points[i].x)) {
      isInside = !isInside;
    }
  }
  return isInside;
};

export const isPointInOval = (px: number, py: number, cx: number, cy: number, rx: number, ry: number) => {
  const dx = px - cx;
  const dy = py - cy;
  return (dx * dx) / (rx * rx) + (dy * dy) / (ry * ry) <= 1;
};

export const isPointInRect = (px: number, py: number, x: number, y: number, w: number, h: number) => {
  return px >= x && px <= x + w && py >= y && py <= y + h;
};

const isPointInsideGenericShape = (px: number, py: number, shape: Shape): boolean => {
  if (shape.type === ToolType.RECT) return isPointInRect(px, py, shape.x, shape.y, shape.width, shape.height);
  if (shape.type === ToolType.OVAL) return isPointInOval(px, py, shape.x + shape.width/2, shape.y + shape.height/2, shape.width/2, shape.height/2);
  if (shape.type === ToolType.POLY && shape.points) return isPointInPolygon(px, py, shape.points);
  return false;
};

export const getIntersectionsWithShape = (p1: {x: number, y: number}, p2: {x: number, y: number}, shape: Shape) => {
    const steps = 300; // Increased resolution for better subtract edges
    const segments: {p1: {x: number, y: number}, p2: {x: number, y: number}}[] = [];
    let currentIn = false;
    let startP = {x: 0, y: 0};

    for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const px = p1.x + (p2.x - p1.x) * t;
        const py = p1.y + (p2.y - p1.y) * t;
        
        let inside = isPointInsideGenericShape(px, py, shape);
        
        // If inside the base shape, check if we are inside any hole
        if (inside && shape.holes && shape.holes.length > 0) {
          for (const hole of shape.holes) {
            if (isPointInsideGenericShape(px, py, hole)) {
              inside = false;
              break;
            }
          }
        }

        if (inside && !currentIn) {
            currentIn = true;
            startP = {x: px, y: py};
        } else if (!inside && currentIn) {
            currentIn = false;
            segments.push({p1: {...startP}, p2: {x: px, y: py}});
        }
    }
    if (currentIn) {
        segments.push({p1: {...startP}, p2: {x: p2.x, y: p2.y}});
    }
    return segments;
};

export interface RenderedLine {
  p1: { x: number; y: number };
  p2: { x: number; y: number };
  hex: string;
  globalColorId: string;
}

const getSpacingAt = (progress: number, anchor: number, direction: number, startS: number, endS: number) => {
    if (direction === 1) {
        if (progress < anchor) return startS;
        const t = (progress - anchor) / (1 - anchor || 1);
        return startS + (endS - startS) * t;
    } else {
        if (progress > anchor) return startS;
        const t = (anchor - progress) / (anchor || 1);
        return startS + (endS - startS) * t;
    }
};

export const generateFillLines = (shape: Shape, globalColors: GlobalColor[]): RenderedLine[] => {
  const lines: RenderedLine[] = [];
  const { x, y, width, height, spacing, fillType, fillMode, startDensity, endDensity, colors } = shape;
  const colorMap = new Map(globalColors.map(c => [c.id, c]));

  if (fillMode === FillMode.UNIFORM) {
    const colorSequence: { id: string; hex: string }[] = [];
    colors.forEach(c => {
      const gc = colorMap.get(c.globalColorId);
      if (gc) {
        for (let i = 0; i < c.weight; i++) colorSequence.push({ id: gc.id, hex: gc.hex });
      }
    });
    if (colorSequence.length === 0) return lines;
    let colorIdx = 0;

    if (fillType === FillType.HORIZONTAL) {
      for (let curY = y; curY <= y + height; curY += spacing) {
        const col = colorSequence[colorIdx % colorSequence.length];
        const segments = getIntersectionsWithShape({ x: x - 5, y: curY }, { x: x + width + 5, y: curY }, shape);
        segments.forEach(seg => lines.push({ ...seg, hex: col.hex, globalColorId: col.id }));
        colorIdx++;
      }
    } else if (fillType === FillType.VERTICAL) {
      for (let curX = x; curX <= x + width; curX += spacing) {
        const col = colorSequence[colorIdx % colorSequence.length];
        const segments = getIntersectionsWithShape({ x: curX, y: y - 5 }, { x: curX, y: y + height + 5 }, shape);
        segments.forEach(seg => lines.push({ ...seg, hex: col.hex, globalColorId: col.id }));
        colorIdx++;
      }
    } else if (fillType === FillType.RADIAL) {
        const cx = x + width / 2;
        const cy = y + height / 2;
        const radius = Math.sqrt(width * width + height * height) + 10;
        const circumference = 2 * Math.PI * radius;
        const numLines = Math.max(1, Math.floor(circumference / spacing));
        for (let i = 0; i < numLines; i++) {
          const angle = (i / numLines) * Math.PI * 2;
          const targetX = cx + Math.cos(angle) * radius;
          const targetY = cy + Math.sin(angle) * radius;
          const col = colorSequence[colorIdx % colorSequence.length];
          const segments = getIntersectionsWithShape({ x: cx, y: cy }, { x: targetX, y: targetY }, shape);
          segments.forEach(seg => lines.push({ ...seg, hex: col.hex, globalColorId: col.id }));
          colorIdx++;
        }
    }
  } else {
    colors.forEach((c) => {
        const gc = colorMap.get(c.globalColorId);
        if (!gc) return;

        const anchor = c.position / 100;
        const direction = anchor <= 0.5 ? 1 : -1;

        if (fillType === FillType.HORIZONTAL) {
            let curY = y;
            while (curY <= y + height) {
                const prog = (curY - y) / (height || 1);
                const segments = getIntersectionsWithShape({ x: x - 5, y: curY }, { x: x + width + 5, y: curY }, shape);
                segments.forEach(seg => lines.push({ ...seg, hex: gc.hex, globalColorId: gc.id }));
                const step = getSpacingAt(prog, anchor, direction, startDensity, endDensity);
                curY += Math.max(0.1, step);
            }
        } else if (fillType === FillType.VERTICAL) {
            let curX = x;
            while (curX <= x + width) {
                const prog = (curX - x) / (width || 1);
                const segments = getIntersectionsWithShape({ x: curX, y: y - 5 }, { x: curX, y: y + height + 5 }, shape);
                segments.forEach(seg => lines.push({ ...seg, hex: gc.hex, globalColorId: gc.id }));
                const step = getSpacingAt(prog, anchor, direction, startDensity, endDensity);
                curX += Math.max(0.1, step);
            }
        } else if (fillType === FillType.RADIAL) {
            const cx = x + width / 2;
            const cy = y + height / 2;
            const radius = Math.sqrt(width * width + height * height) + 10;
            const circumference = 2 * Math.PI * radius;
            
            let curDist = 0;
            while (curDist < circumference) {
                const angle = (curDist / circumference) * Math.PI * 2;
                const normalizedAngle = angle / Math.PI; 
                const prog = 1 - Math.abs(normalizedAngle - 1); 
                
                const targetX = cx + Math.cos(angle) * radius;
                const targetY = cy + Math.sin(angle) * radius;
                const segments = getIntersectionsWithShape({ x: cx, y: cy }, { x: targetX, y: targetY }, shape);
                segments.forEach(seg => lines.push({ ...seg, hex: gc.hex, globalColorId: gc.id }));
                
                const step = getSpacingAt(prog, anchor, direction, startDensity, endDensity);
                curDist += Math.max(0.1, step);
            }
        }
    });
  }

  return lines;
};
