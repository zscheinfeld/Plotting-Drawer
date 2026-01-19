
import React, { useState, useRef, useEffect, useMemo } from 'react';
import { 
  Square, 
  Circle, 
  MousePointer2, 
  Pentagon, 
  Download, 
  Plus, 
  Trash2, 
  Settings2,
  Move,
  Layers,
  Magnet,
  Maximize,
  ZoomIn,
  ZoomOut,
  AlignJustify,
  AlignCenter,
  Target,
  Copy,
  Palette,
  LayoutGrid,
  Zap,
  Droplets,
  Type,
  Hand,
  GripHorizontal,
  Eraser
} from 'lucide-react';
import { ToolType, FillType, FillMode, Shape, CanvasSettings, ColorEntry, GlobalColor, LabelPosition } from './types';
import { MM_TO_PX, INCH_TO_MM, generateFillLines } from './utils/geometry';

const DEFAULT_GLOBAL_COLORS: GlobalColor[] = [
  { id: 'c', name: 'Cyan', hex: '#00FFFF' },
  { id: 'm', name: 'Magenta', hex: '#FF00FF' },
  { id: 'y', name: 'Yellow', hex: '#FFFF00' },
  { id: 'k', name: 'Black', hex: '#000000' },
];

const DEFAULT_CANVAS: CanvasSettings = {
  widthInches: 5.5,
  heightInches: 8.5,
  gridResolution: 5,
  simulateInk: true
};

const App: React.FC = () => {
  const [settings, setSettings] = useState<CanvasSettings>(DEFAULT_CANVAS);
  const [globalColors, setGlobalColors] = useState<GlobalColor[]>(DEFAULT_GLOBAL_COLORS);
  const [tool, setTool] = useState<ToolType>(ToolType.SELECT);
  const [subtractMode, setSubtractMode] = useState<ToolType.RECT | ToolType.OVAL | ToolType.POLY>(ToolType.RECT);
  const [shapes, setShapes] = useState<Shape[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [isDrawing, setIsDrawing] = useState(false);
  const [currentShape, setCurrentShape] = useState<Partial<Shape> | null>(null);
  const [tabPressed, setTabPressed] = useState(false);
  const [globalSnap, setGlobalSnap] = useState(true);
  
  // View State
  const [zoom, setZoom] = useState(1);
  const [panOffset, setPanOffset] = useState({ x: 0, y: 0 });

  // Floating Panel Positions
  const [toolbarPos, setToolbarPos] = useState({ x: 0, y: 32 });
  const [zoomPanelPos, setZoomPanelPos] = useState({ x: 0, y: 32 });

  const [lastUsedSettings, setLastUsedSettings] = useState({
    fillType: FillType.HORIZONTAL,
    fillMode: FillMode.UNIFORM,
    spacing: 2,
    startDensity: 1,
    endDensity: 5,
    colors: [{ globalColorId: 'k', weight: 1, position: 0 }],
    showLabel: false,
    labelPosition: LabelPosition.TOP_RIGHT,
    labelFontSize: 3,
    labelMargin: 2
  });

  const canvasRef = useRef<HTMLDivElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const dragStartRef = useRef<{ x: number, y: number } | null>(null);
  const panStartRef = useRef<{ x: number, y: number } | null>(null);

  const gridOffset = useMemo(() => {
    const wMM = settings.widthInches * INCH_TO_MM;
    const hMM = settings.heightInches * INCH_TO_MM;
    return {
      x: (wMM % settings.gridResolution) / 2,
      y: (hMM % settings.gridResolution) / 2
    };
  }, [settings.widthInches, settings.heightInches, settings.gridResolution]);

  const snapValue = (val: number, isY: boolean = false) => {
    if (!globalSnap) return val;
    const offset = isY ? gridOffset.y : gridOffset.x;
    return Math.round((val - offset) / settings.gridResolution) * settings.gridResolution + offset;
  };

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Tab') {
        e.preventDefault();
        setTabPressed(true);
      }
      if (e.key === 'Delete' || e.key === 'Backspace') {
        if (selectedId) {
          setShapes(prev => prev.filter(s => s.id !== selectedId));
          setSelectedId(null);
        }
      }
    };
    const handleKeyUp = (e: KeyboardEvent) => {
      if (e.key === 'Tab') setTabPressed(false);
    };
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
    };
  }, [selectedId]);

  const getPointerPos = (e: React.PointerEvent) => {
    if (!canvasRef.current) return { x: 0, y: 0 };
    const rect = canvasRef.current.getBoundingClientRect();
    return {
      x: (e.clientX - rect.left) / (MM_TO_PX * zoom),
      y: (e.clientY - rect.top) / (MM_TO_PX * zoom)
    };
  };

  const findShapeAt = (pos: {x: number, y: number}) => {
    return [...shapes].reverse().find(s => {
      return pos.x >= s.x && pos.x <= s.x + s.width && pos.y >= s.y && pos.y <= s.y + s.height;
    });
  };

  const handlePointerDown = (e: React.PointerEvent) => {
    if (e.button !== 0) return;
    (e.target as HTMLElement).setPointerCapture(e.pointerId);

    const pos = getPointerPos(e);

    if (tool === ToolType.PAN) {
      setIsDrawing(true);
      panStartRef.current = { x: e.clientX - panOffset.x, y: e.clientY - panOffset.y };
    } else if (tool === ToolType.SELECT) {
      const found = findShapeAt(pos);
      setSelectedId(found ? found.id : null);
    } else if (tool === ToolType.DRAG && selectedId) {
        setIsDrawing(true);
        const original = shapes.find(s => s.id === selectedId);
        if (original) {
            dragStartRef.current = { x: pos.x - original.x, y: pos.y - original.y };
            setCurrentShape({ ...original });
        }
    } else if ([ToolType.RECT, ToolType.OVAL, ToolType.POLY, ToolType.SUBTRACT].includes(tool)) {
      setIsDrawing(true);
      const startX = snapValue(pos.x);
      const startY = snapValue(pos.y, true);
      
      const drawType = tool === ToolType.SUBTRACT ? subtractMode : tool as any;

      const newShape: Partial<Shape> = {
        id: Math.random().toString(36).substr(2, 9),
        type: drawType,
        x: startX,
        y: startY,
        width: 0,
        height: 0,
        rotation: 0,
        fillType: lastUsedSettings.fillType,
        fillMode: lastUsedSettings.fillMode,
        spacing: lastUsedSettings.spacing,
        startDensity: lastUsedSettings.startDensity,
        endDensity: lastUsedSettings.endDensity,
        colors: lastUsedSettings.colors.map(c => ({
            ...c,
            id: Math.random().toString(36).substr(2, 9)
        })),
        showLabel: lastUsedSettings.showLabel,
        labelPosition: lastUsedSettings.labelPosition,
        labelFontSize: lastUsedSettings.labelFontSize,
        labelMargin: lastUsedSettings.labelMargin,
        holes: []
      };
      if (drawType === ToolType.POLY) {
          newShape.points = [{x: startX, y: startY}];
      }
      setCurrentShape(newShape);
    }
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!isDrawing) return;
    const pos = getPointerPos(e);

    if (tool === ToolType.PAN && panStartRef.current) {
      setPanOffset({
        x: e.clientX - panStartRef.current.x,
        y: e.clientY - panStartRef.current.y
      });
    } else if (currentShape && (currentShape.type === ToolType.RECT || currentShape.type === ToolType.OVAL)) {
      const curX = currentShape.x || 0;
      const curY = currentShape.y || 0;
      let targetX = snapValue(pos.x);
      let targetY = snapValue(pos.y, true);
      let w = targetX - curX;
      let h = targetY - curY;
      if (tabPressed) {
          const size = Math.max(Math.abs(w), Math.abs(h));
          w = w < 0 ? -size : size;
          h = h < 0 ? -size : size;
      }
      setCurrentShape(prev => ({ ...prev, width: w, height: h }));
    } else if (currentShape && currentShape.type === ToolType.POLY) {
        setCurrentShape(prev => {
            const points = [...(prev?.points || [])];
            points[points.length - 1] = { x: snapValue(pos.x), y: snapValue(pos.y, true) };
            return { ...prev, points };
        });
    } else if (tool === ToolType.DRAG && selectedId && dragStartRef.current) {
        const nxRaw = pos.x - dragStartRef.current!.x;
        const nyRaw = pos.y - dragStartRef.current!.y;
        const nx = snapValue(nxRaw);
        const ny = snapValue(nyRaw, true);
        setShapes(prev => prev.map(s => {
            if (s.id === selectedId) {
                if (s.type === ToolType.POLY && s.points) {
                    const dx = nx - s.x;
                    const dy = ny - s.y;
                    return { ...s, x: nx, y: ny, points: s.points.map(p => ({ x: p.x + dx, y: p.y + dy })) };
                }
                return { ...s, x: nx, y: ny };
            }
            return s;
        }));
    }
  };

  const handlePointerUp = (e: React.PointerEvent) => {
    if (!isDrawing) return;
    if (tool === ToolType.POLY || (tool === ToolType.SUBTRACT && subtractMode === ToolType.POLY)) {
        const pos = getPointerPos(e);
        const targetPos = { x: snapValue(pos.x), y: snapValue(pos.y, true) };
        setCurrentShape(prev => ({ ...prev, points: [...(prev?.points || []), targetPos] }));
        return; 
    }

    if (currentShape && currentShape.id) {
        const finalShape = { ...currentShape } as Shape;
        if (finalShape.width < 0) { finalShape.x += finalShape.width; finalShape.width = Math.abs(finalShape.width); }
        if (finalShape.height < 0) { finalShape.y += finalShape.height; finalShape.height = Math.abs(finalShape.height); }

        if (tool === ToolType.SUBTRACT) {
          const pos = getPointerPos(e);
          // Try to find the shape we are subtracting from
          const baseShape = findShapeAt(pos);
          if (baseShape) {
            setShapes(prev => prev.map(s => {
              if (s.id === baseShape.id) {
                return { ...s, holes: [...s.holes, finalShape] };
              }
              return s;
            }));
          }
        } else if (tool !== ToolType.DRAG && tool !== ToolType.PAN) {
          setShapes(prev => [...prev, finalShape]);
          setSelectedId(finalShape.id);
        }
    }
    
    setIsDrawing(false);
    setCurrentShape(null);
    dragStartRef.current = null;
    panStartRef.current = null;
  };

  const finishPoly = () => {
    if (currentShape?.points && currentShape.points.length > 2) {
      const pts = currentShape.points;
      const minX = Math.min(...pts.map(p => p.x));
      const maxX = Math.max(...pts.map(p => p.x));
      const minY = Math.min(...pts.map(p => p.y));
      const maxY = Math.max(...pts.map(p => p.y));
      const finalShape: Shape = {
          ...(currentShape as Shape),
          x: minX,
          y: minY,
          width: maxX - minX,
          height: maxY - minY,
      };

      if (tool === ToolType.SUBTRACT) {
        const baseShape = shapes.find(s => s.id === selectedId) || shapes[shapes.length-1];
        if (baseShape) {
          setShapes(prev => prev.map(s => {
            if (s.id === baseShape.id) {
              return { ...s, holes: [...s.holes, finalShape] };
            }
            return s;
          }));
        }
      } else {
        setShapes(prev => [...prev, finalShape]);
        setSelectedId(finalShape.id);
      }
      
      setIsDrawing(false);
      setCurrentShape(null);
    }
  };

  const getLabelContent = (shape: Shape) => {
    const initials = shape.colors.map(c => {
      const gc = globalColors.find(g => g.id === c.globalColorId);
      return gc ? gc.name.charAt(0).toUpperCase() : '?';
    }).join(',');
    const spacing = shape.fillMode === FillMode.UNIFORM ? `${shape.spacing}mm` : `${shape.startDensity}-${shape.endDensity}mm`;
    return `(${initials}, ${spacing})`;
  };

  const getLabelCoords = (shape: Shape) => {
    const { x, y, width: w, height: h, labelPosition: pos, labelMargin: m } = shape;
    const cx = x + w / 2;
    const cy = y + h / 2;
    let lx = 0, ly = 0;
    let anchor: 'start' | 'middle' | 'end' = 'start';
    let baseline: 'middle' | 'hanging' | 'auto' = 'middle';

    switch (pos) {
      case LabelPosition.TOP_LEFT: lx = x - m; ly = y; anchor = 'end'; baseline = 'hanging'; break;
      case LabelPosition.TOP: lx = cx; ly = y - m; anchor = 'middle'; baseline = 'auto'; break;
      case LabelPosition.TOP_RIGHT: lx = x + w + m; ly = y; anchor = 'start'; baseline = 'hanging'; break;
      case LabelPosition.LEFT: lx = x - m; ly = cy; anchor = 'end'; baseline = 'middle'; break;
      case LabelPosition.CENTER: lx = cx; ly = cy; anchor = 'middle'; baseline = 'middle'; break;
      case LabelPosition.RIGHT: lx = x + w + m; ly = cy; anchor = 'start'; baseline = 'middle'; break;
      case LabelPosition.BOTTOM_LEFT: lx = x - m; ly = y + h; anchor = 'end'; baseline = 'auto'; break;
      case LabelPosition.BOTTOM: lx = cx; ly = y + h + m; anchor = 'middle'; baseline = 'hanging'; break;
      case LabelPosition.BOTTOM_RIGHT: lx = x + w + m; ly = y + h; anchor = 'start'; baseline = 'auto'; break;
    }
    return { x: lx * MM_TO_PX, y: ly * MM_TO_PX, anchor, baseline };
  };

  const exportSVG = () => {
    const widthPx = settings.widthInches * INCH_TO_MM * MM_TO_PX;
    const heightPx = settings.heightInches * INCH_TO_MM * MM_TO_PX;
    let svgContent = `<svg viewBox="0 0 ${widthPx} ${heightPx}" width="${settings.widthInches}in" height="${settings.heightInches}in" xmlns="http://www.w3.org/2000/svg" style="background: white">\n`;
    
    const groups: Record<string, string[]> = {};
    shapes.forEach(shape => {
      const lines = generateFillLines(shape, globalColors);
      lines.forEach(line => {
        if (!groups[line.globalColorId]) groups[line.globalColorId] = [];
        const opacity = settings.simulateInk ? 0.9 : 1.0;
        groups[line.globalColorId].push(`  <line x1="${line.p1.x * MM_TO_PX}" y1="${line.p1.y * MM_TO_PX}" x2="${line.p2.x * MM_TO_PX}" y2="${line.p2.y * MM_TO_PX}" stroke="${line.hex}" stroke-width="0.5" stroke-opacity="${opacity}" />\n`);
      });
    });
    Object.entries(groups).forEach(([colorId, lines]) => {
      const gc = globalColors.find(c => c.id === colorId);
      const layerName = gc ? gc.name : colorId;
      const blendMode = settings.simulateInk ? ' style="mix-blend-mode: multiply"' : '';
      svgContent += `<g id="layer-${layerName.replace(/\s+/g, '-').toLowerCase()}" fill="none"${blendMode}>\n`;
      svgContent += lines.join('');
      svgContent += `</g>\n`;
    });

    svgContent += `<g id="text" font-family="Arial" fill="black">\n`;
    shapes.forEach(shape => {
      if (shape.showLabel) {
        const content = getLabelContent(shape);
        const { x: lx, y: ly, anchor, baseline } = getLabelCoords(shape);
        const dy = baseline === 'middle' ? '0.35em' : (baseline === 'hanging' ? '0.8em' : '0');
        svgContent += `  <text x="${lx}" y="${ly}" font-size="${shape.labelFontSize * MM_TO_PX}" text-anchor="${anchor}" dominant-baseline="${baseline === 'auto' ? 'alphabetic' : baseline}" dy="${dy}">${content}</text>\n`;
      }
    });
    svgContent += `</g>\n</svg>`;
    const blob = new Blob([svgContent], { type: 'image/svg+xml' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = 'plotter_pattern.svg'; a.click();
  };

  const fitToScreen = () => {
    if (!containerRef.current) return;
    const padding = 100;
    const availableWidth = containerRef.current.clientWidth - padding;
    const availableHeight = containerRef.current.clientHeight - padding;
    const canvasWidth = settings.widthInches * INCH_TO_MM * MM_TO_PX;
    const canvasHeight = settings.heightInches * INCH_TO_MM * MM_TO_PX;
    const ratio = Math.min(availableWidth / canvasWidth, availableHeight / canvasHeight);
    setZoom(ratio);
    setPanOffset({ x: 0, y: 0 });
  };

  const selectedShape = shapes.find(s => s.id === selectedId);

  const updateSelected = (updates: Partial<Shape>) => {
    if (!selectedId) return;
    setShapes(prev => prev.map(s => {
        if (s.id === selectedId) {
            const next = { ...s, ...updates };
            setLastUsedSettings({ ...lastUsedSettings, ...next });
            return next;
        }
        return s;
    }));
  };

  const duplicateSelected = () => {
    if (!selectedShape) return;
    const offset = settings.gridResolution;
    const newId = Math.random().toString(36).substr(2, 9);
    const newShape: Shape = { ...selectedShape, id: newId, x: selectedShape.x + offset, y: selectedShape.y + offset, points: selectedShape.points?.map(p => ({ x: p.x + offset, y: p.y + offset })), holes: selectedShape.holes.map(h => ({...h, id: Math.random().toString(36).substr(2,9)})) };
    setShapes(prev => [...prev, newShape]);
    setSelectedId(newId);
  };

  const addColorEntry = () => {
    if (!selectedShape) return;
    const newEntry: ColorEntry = {
      id: Math.random().toString(36).substr(2, 9),
      globalColorId: globalColors[0]?.id || 'k',
      weight: 1,
      position: 50
    };
    updateSelected({ colors: [...selectedShape.colors, newEntry] });
  };

  const updateColorEntry = (id: string, updates: Partial<ColorEntry>) => {
    if (!selectedShape) return;
    updateSelected({
      colors: selectedShape.colors.map(c => c.id === id ? { ...c, ...updates } : c)
    });
  };

  const removeColorEntry = (id: string) => {
    if (!selectedShape || selectedShape.colors.length <= 1) return;
    updateSelected({
      colors: selectedShape.colors.filter(c => c.id !== id)
    });
  };

  const addGlobalColor = () => {
    const newColor: GlobalColor = { id: Math.random().toString(36).substr(2, 9), name: `Color ${globalColors.length + 1}`, hex: '#000000' };
    setGlobalColors([...globalColors, newColor]);
  };

  const updateGlobalColor = (id: string, updates: Partial<GlobalColor>) => {
    setGlobalColors(prev => prev.map(c => c.id === id ? { ...c, ...updates } : c));
  };

  const removeGlobalColor = (id: string) => {
    if (globalColors.length <= 1) return;
    setGlobalColors(prev => prev.filter(c => c.id !== id));
  };

  const canvasWidthPx = settings.widthInches * INCH_TO_MM * MM_TO_PX;
  const canvasHeightPx = settings.heightInches * INCH_TO_MM * MM_TO_PX;
  const gridStep = settings.gridResolution * MM_TO_PX;

  const handlePanelDrag = (e: React.PointerEvent, setter: React.Dispatch<React.SetStateAction<{x: number, y: number}>>, current: {x: number, y: number}, isBottom: boolean = false) => {
    const startX = e.clientX;
    const startY = e.clientY;
    const startPos = { ...current };

    const onMove = (moveEvent: PointerEvent) => {
      const dx = moveEvent.clientX - startX;
      const dy = moveEvent.clientY - startY;
      setter({
        x: startPos.x + dx,
        y: isBottom ? startPos.y - dy : startPos.y + dy
      });
    };

    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };
  
  return (
    <div className="flex h-screen w-screen overflow-hidden bg-zinc-950 text-zinc-100 font-sans selection:bg-indigo-500/30">
      <main ref={containerRef} className="flex-1 relative overflow-hidden flex items-center justify-center select-none bg-zinc-900 touch-none">
        
        {/* Draggable Top Toolbar */}
        <div 
          className="absolute z-30 flex items-center gap-1 bg-zinc-900/90 backdrop-blur-xl border border-zinc-800 shadow-2xl rounded-2xl px-2 py-2"
          style={{ 
            top: toolbarPos.y, 
            left: `calc(50% + ${toolbarPos.x}px)`, 
            transform: 'translateX(-50%)' 
          }}
        >
          <div 
            className="cursor-grab active:cursor-grabbing p-2 text-zinc-600 hover:text-zinc-400"
            onPointerDown={(e) => handlePanelDrag(e, setToolbarPos, toolbarPos)}
          >
            <GripHorizontal size={14} />
          </div>
          <ToolbarButton icon={<MousePointer2 size={18}/>} active={tool === ToolType.SELECT} onClick={() => setTool(ToolType.SELECT)} tooltip="Select" />
          <ToolbarButton icon={<Hand size={18}/>} active={tool === ToolType.PAN} onClick={() => setTool(ToolType.PAN)} tooltip="Pan Workspace" />
          <ToolbarButton icon={<Move size={18}/>} active={tool === ToolType.DRAG} onClick={() => setTool(ToolType.DRAG)} tooltip="Move Shape" />
          <div className="w-px h-6 bg-zinc-800 mx-1" />
          <ToolbarButton icon={<Square size={18}/>} active={tool === ToolType.RECT} onClick={() => setTool(ToolType.RECT)} tooltip="Rectangle" />
          <ToolbarButton icon={<Circle size={18}/>} active={tool === ToolType.OVAL} onClick={() => setTool(ToolType.OVAL)} tooltip="Oval" />
          <ToolbarButton icon={<Pentagon size={18}/>} active={tool === ToolType.POLY} onClick={() => setTool(ToolType.POLY)} tooltip="Polygon" />
          <div className="w-px h-6 bg-zinc-800 mx-1" />
          <div className="relative group">
            <ToolbarButton icon={<Eraser size={18}/>} active={tool === ToolType.SUBTRACT} onClick={() => setTool(ToolType.SUBTRACT)} tooltip="Subtract" />
            {tool === ToolType.SUBTRACT && (
              <div className="absolute top-full left-1/2 -translate-x-1/2 mt-2 bg-zinc-900 border border-zinc-800 p-1 rounded-xl shadow-2xl flex gap-1">
                <button onClick={() => setSubtractMode(ToolType.RECT)} className={`p-2 rounded-lg ${subtractMode === ToolType.RECT ? 'bg-indigo-600 text-white' : 'text-zinc-500 hover:bg-zinc-800'}`}><Square size={14}/></button>
                <button onClick={() => setSubtractMode(ToolType.OVAL)} className={`p-2 rounded-lg ${subtractMode === ToolType.OVAL ? 'bg-indigo-600 text-white' : 'text-zinc-500 hover:bg-zinc-800'}`}><Circle size={14}/></button>
                <button onClick={() => setSubtractMode(ToolType.POLY)} className={`p-2 rounded-lg ${subtractMode === ToolType.POLY ? 'bg-indigo-600 text-white' : 'text-zinc-500 hover:bg-zinc-800'}`}><Pentagon size={14}/></button>
              </div>
            )}
          </div>
          <div className="w-px h-6 bg-zinc-800 mx-1" />
          <ToolbarButton icon={<Magnet size={18}/>} active={globalSnap} onClick={() => setGlobalSnap(!globalSnap)} tooltip="Grid Snapping" />
          {isDrawing && currentShape && currentShape.type === ToolType.POLY && (
              <button onClick={finishPoly} className="ml-2 px-3 py-1.5 bg-indigo-600 text-white text-xs font-bold rounded-lg hover:bg-indigo-700 transition-colors">Done</button>
          )}
        </div>

        {/* Draggable Zoom Panel */}
        <div 
          className="absolute z-30 flex items-center gap-4 bg-zinc-900/90 backdrop-blur-xl border border-zinc-800 shadow-2xl rounded-2xl px-3 py-2"
          style={{ 
            bottom: zoomPanelPos.y, 
            left: `calc(50% + ${zoomPanelPos.x}px)`, 
            transform: 'translateX(-50%)' 
          }}
        >
          <div 
            className="cursor-grab active:cursor-grabbing p-2 text-zinc-600 hover:text-zinc-400"
            onPointerDown={(e) => handlePanelDrag(e, setZoomPanelPos, zoomPanelPos, true)}
          >
            <GripHorizontal size={14} />
          </div>
          <div className="flex items-center gap-1">
            <button onClick={() => setZoom(z => Math.max(0.1, z - 0.1))} className="p-1.5 hover:bg-zinc-800 rounded-lg text-zinc-400"><ZoomOut size={16} /></button>
            <span className="text-xs font-bold w-12 text-center text-zinc-200">{Math.round(zoom * 100)}%</span>
            <button onClick={() => setZoom(z => Math.min(5, z + 0.1))} className="p-1.5 hover:bg-zinc-800 rounded-lg text-zinc-400"><ZoomIn size={16} /></button>
          </div>
          <div className="w-px h-6 bg-zinc-800" />
          <button onClick={fitToScreen} className="flex items-center gap-2 px-3 py-1.5 hover:bg-indigo-500/10 text-indigo-400 rounded-lg transition-colors text-xs font-bold"><Maximize size={16} /> Fit</button>
        </div>

        {/* Canvas Area */}
        <div 
          ref={canvasRef}
          className="bg-white relative shadow-[0_0_100px_rgba(0,0,0,0.5)] origin-center transition-transform duration-75 ease-out touch-none"
          style={{ 
            width: canvasWidthPx, 
            height: canvasHeightPx, 
            transform: `translate(${panOffset.x}px, ${panOffset.y}px) scale(${zoom})`,
          }}
          onPointerDown={handlePointerDown} onPointerMove={handlePointerMove} onPointerUp={handlePointerUp}
        >
          <div className="absolute inset-0 pointer-events-none opacity-20">
            <svg width="100%" height="100%">
              <defs>
                <pattern id="grid" width={gridStep} height={gridStep} patternUnits="userSpaceOnUse" x={gridOffset.x * MM_TO_PX} y={gridOffset.y * MM_TO_PX}>
                  <circle cx="1" cy="1" r="1" fill="#4f46e5" />
                </pattern>
              </defs>
              <rect width="100%" height="100%" fill="url(#grid)" />
            </svg>
          </div>
          <svg width="100%" height="100%" className="absolute inset-0 pointer-events-none">
            {shapes.map(shape => {
              const lines = generateFillLines(shape, globalColors);
              const { x: lx, y: ly, anchor, baseline } = getLabelCoords(shape);
              return (
                <g 
                  key={shape.id} 
                  className={selectedId === shape.id ? 'opacity-100' : 'opacity-80'}
                  style={{ mixBlendMode: settings.simulateInk ? 'multiply' : 'normal' }}
                >
                  {lines.map((line, idx) => (
                    <line 
                        key={idx} 
                        x1={line.p1.x * MM_TO_PX} 
                        y1={line.p1.y * MM_TO_PX} 
                        x2={line.p2.x * MM_TO_PX} 
                        y2={line.p2.y * MM_TO_PX} 
                        stroke={line.hex} 
                        strokeWidth={selectedId === shape.id ? 1 : 0.8} 
                        strokeOpacity={settings.simulateInk ? 0.9 : 1.0}
                    />
                  ))}
                  {shape.showLabel && (
                    <text 
                      x={lx} y={ly} fontFamily="Arial" fontSize={shape.labelFontSize * MM_TO_PX} 
                      textAnchor={anchor} dominantBaseline={baseline === 'auto' ? 'alphabetic' : baseline}
                      dy={baseline === 'middle' ? '0.35em' : (baseline === 'hanging' ? '0.8em' : '0')}
                      fill="black"
                    >
                      {getLabelContent(shape)}
                    </text>
                  )}
                  {selectedId === shape.id && (
                      <rect x={shape.x * MM_TO_PX - 2} y={shape.y * MM_TO_PX - 2} width={shape.width * MM_TO_PX + 4} height={shape.height * MM_TO_PX + 4} fill="none" stroke="#6366f1" strokeWidth="1" strokeDasharray="4 4" />
                  )}
                </g>
              );
            })}
            {isDrawing && currentShape && tool !== ToolType.DRAG && tool !== ToolType.PAN && (
                <g opacity="0.5">
                    {currentShape.type === ToolType.RECT && (
                        <rect x={(currentShape.width! < 0 ? currentShape.x! + currentShape.width! : currentShape.x!) * MM_TO_PX} y={(currentShape.height! < 0 ? currentShape.y! + currentShape.height! : currentShape.y!) * MM_TO_PX} width={Math.abs(currentShape.width!) * MM_TO_PX} height={Math.abs(currentShape.height!) * MM_TO_PX} fill="none" stroke={tool === ToolType.SUBTRACT ? "#ef4444" : "#4f46e5"} strokeWidth="1.5" strokeDasharray="4 4" />
                    )}
                    {currentShape.type === ToolType.OVAL && (
                        <ellipse cx={(currentShape.x! + currentShape.width! / 2) * MM_TO_PX} cy={(currentShape.y! + currentShape.height! / 2) * MM_TO_PX} rx={Math.abs(currentShape.width! / 2) * MM_TO_PX} ry={Math.abs(currentShape.height! / 2) * MM_TO_PX} fill="none" stroke={tool === ToolType.SUBTRACT ? "#ef4444" : "#4f46e5"} strokeWidth="1.5" strokeDasharray="4 4" />
                    )}
                    {currentShape.type === ToolType.POLY && currentShape.points && (
                        <polyline points={currentShape.points.map(p => `${p.x * MM_TO_PX},${p.y * MM_TO_PX}`).join(' ')} fill="none" stroke={tool === ToolType.SUBTRACT ? "#ef4444" : "#4f46e5"} strokeWidth="1.5" strokeDasharray="4 4" />
                    )}
                </g>
            )}
          </svg>
        </div>
      </main>

      <aside className="w-80 h-full bg-zinc-900 border-l border-zinc-800 shadow-2xl z-20 overflow-y-auto flex flex-col">
        <div className="p-6 space-y-8 flex-1">
          <div>
            <h1 className="text-xl font-bold tracking-tight mb-1 text-white">PlotterPattern</h1>
            <p className="text-zinc-500 text-xs">Professional tool for iPad & Plotters</p>
          </div>

          <div className="space-y-4">
            <h3 className="text-[10px] font-bold text-zinc-500 uppercase tracking-widest flex items-center gap-2"><Palette size={12} /> Global Colors</h3>
            <div className="space-y-2">
              {globalColors.map(gc => (
                <div key={gc.id} className="flex items-center gap-2 group bg-zinc-950/50 p-1 rounded-lg border border-transparent hover:border-zinc-800 transition-colors">
                  <input type="color" value={gc.hex} onChange={e => updateGlobalColor(gc.id, { hex: e.target.value })} className="w-8 h-8 rounded cursor-pointer border-none bg-transparent" />
                  <input type="text" value={gc.name} onChange={e => updateGlobalColor(gc.id, { name: e.target.value })} className="flex-1 bg-transparent text-xs font-bold text-zinc-300 focus:outline-none focus:text-white" />
                  <button onClick={() => removeGlobalColor(gc.id)} className="p-1 text-zinc-600 hover:text-red-500 transition-colors opacity-0 group-hover:opacity-100"><Trash2 size={14} /></button>
                </div>
              ))}
              <div className="space-y-2 pt-2">
                <button onClick={addGlobalColor} className="w-full flex items-center justify-center gap-1 py-2 text-[10px] font-bold uppercase text-indigo-400 border border-dashed border-indigo-400/30 rounded-lg hover:bg-indigo-400/5 transition-colors"><Plus size={12} /> Add Color</button>
                <button 
                  onClick={() => setSettings(s => ({ ...s, simulateInk: !s.simulateInk }))}
                  className={`w-full flex items-center justify-center gap-2 py-2.5 rounded-lg text-[10px] font-bold uppercase transition-all shadow-sm ${settings.simulateInk ? 'bg-indigo-600 text-white' : 'bg-zinc-800 text-zinc-400 hover:bg-zinc-700 border border-zinc-700'}`}
                >
                  <Droplets size={14} /> {settings.simulateInk ? 'Ink Simulation On' : 'Ink Simulation Off'}
                </button>
              </div>
            </div>
          </div>

          <div className="space-y-4">
            <h3 className="text-[10px] font-bold text-zinc-500 uppercase tracking-widest flex items-center gap-2"><Settings2 size={12} /> Canvas Settings</h3>
            <div className="grid grid-cols-2 gap-4">
              <CanvasInput label="Width (in)" value={settings.widthInches} onChange={v => setSettings(s => ({ ...s, widthInches: v }))} />
              <CanvasInput label="Height (in)" value={settings.heightInches} onChange={v => setSettings(s => ({ ...s, heightInches: v }))} />
            </div>
          </div>

          {selectedShape ? (
            <div className="space-y-6 animate-in slide-in-from-right duration-200 pb-10">
              <div className="flex items-center justify-between border-t border-zinc-800 pt-6">
                <h3 className="text-[10px] font-bold text-zinc-500 uppercase tracking-widest flex items-center gap-2"><Layers size={12} /> Properties</h3>
                <div className="flex items-center gap-1">
                    <button onClick={duplicateSelected} className="p-1.5 hover:bg-zinc-800 text-zinc-500 hover:text-indigo-400 rounded transition-colors" title="Duplicate"><Copy size={16} /></button>
                    <button onClick={() => { setShapes(shapes.filter(s => s.id !== selectedId)); setSelectedId(null); }} className="p-1.5 hover:bg-zinc-800 text-zinc-500 hover:text-red-500 rounded transition-colors" title="Delete"><Trash2 size={16} /></button>
                </div>
              </div>

              <div className="space-y-5">
                <div>
                  <label className="text-[10px] font-bold text-zinc-500 mb-2 block uppercase">Orientation</label>
                  <div className="flex bg-zinc-950 p-1 rounded-xl gap-1">
                    <FillTypeBtn active={selectedShape.fillType === FillType.HORIZONTAL} onClick={() => updateSelected({ fillType: FillType.HORIZONTAL })} icon={<AlignJustify size={16} />} label="Horiz" />
                    <FillTypeBtn active={selectedShape.fillType === FillType.VERTICAL} onClick={() => updateSelected({ fillType: FillType.VERTICAL })} icon={<AlignCenter size={16} className="rotate-90" />} label="Vert" />
                    <FillTypeBtn active={selectedShape.fillType === FillType.RADIAL} onClick={() => updateSelected({ fillType: FillType.RADIAL })} icon={<Target size={16} />} label="Radial" />
                  </div>
                </div>

                <div>
                  <label className="text-[10px] font-bold text-zinc-500 mb-2 block uppercase">Fill Mode</label>
                  <div className="flex bg-zinc-950 p-1 rounded-xl gap-1">
                    <ModeBtn active={selectedShape.fillMode === FillMode.UNIFORM} onClick={() => updateSelected({ fillMode: FillMode.UNIFORM })} icon={<LayoutGrid size={16} />} label="Uniform" />
                    <ModeBtn active={selectedShape.fillMode === FillMode.GRADUAL} onClick={() => updateSelected({ fillMode: FillMode.GRADUAL })} icon={<Zap size={16} />} label="Gradual" />
                  </div>
                </div>

                {selectedShape.fillMode === FillMode.UNIFORM ? (
                    <div>
                        <label className="text-[10px] font-bold text-zinc-500 mb-1 block uppercase">Spacing (mm)</label>
                        <div className="flex items-center gap-3 bg-zinc-950 p-3 rounded-xl border border-zinc-800">
                            <input type="range" min="0.5" max="20" step="0.5" value={selectedShape.spacing} onChange={e => updateSelected({ spacing: parseFloat(e.target.value) })} className="flex-1 accent-indigo-500" />
                            <span className="text-sm font-bold w-12 text-right text-indigo-400">{selectedShape.spacing}mm</span>
                        </div>
                    </div>
                ) : (
                    <div className="grid grid-cols-2 gap-3">
                        <CanvasInput label="Start Dens" value={selectedShape.startDensity} onChange={v => updateSelected({ startDensity: v })} />
                        <CanvasInput label="End Dens" value={selectedShape.endDensity} onChange={v => updateSelected({ endDensity: v })} />
                    </div>
                )}

                {selectedShape.holes.length > 0 && (
                  <div className="space-y-2">
                    <label className="text-[10px] font-bold text-zinc-500 block uppercase">Subtracted Shapes</label>
                    <div className="space-y-1">
                      {selectedShape.holes.map((hole, idx) => (
                        <div key={hole.id} className="flex items-center justify-between bg-zinc-950 p-2 rounded-lg border border-zinc-800">
                          <span className="text-[10px] font-bold text-zinc-400">Hole {idx + 1} ({hole.type})</span>
                          <button onClick={() => updateSelected({ holes: selectedShape.holes.filter(h => h.id !== hole.id) })} className="text-zinc-600 hover:text-red-500"><Trash2 size={12} /></button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <div className="space-y-4 pt-2 border-t border-zinc-800">
                  <div className="flex items-center justify-between">
                    <label className="text-[10px] font-bold text-zinc-500 block uppercase flex items-center gap-2"><Type size={12} /> Labeling</label>
                    <input type="checkbox" checked={selectedShape.showLabel} onChange={e => updateSelected({ showLabel: e.target.checked })} className="w-5 h-5 accent-indigo-600 bg-zinc-950 border-zinc-800 rounded" />
                  </div>
                  
                  {selectedShape.showLabel && (
                    <div className="space-y-4 animate-in fade-in slide-in-from-top-2">
                      <div className="grid grid-cols-2 gap-3">
                        <CanvasInput label="Size (mm)" value={selectedShape.labelFontSize} onChange={v => updateSelected({ labelFontSize: v })} />
                        <CanvasInput label="Margin (mm)" value={selectedShape.labelMargin} onChange={v => updateSelected({ labelMargin: v })} />
                      </div>

                      <div className="grid grid-cols-3 gap-1 max-w-[120px] mx-auto p-1 bg-zinc-950 rounded-lg border border-zinc-800">
                        {Object.values(LabelPosition).map(pos => (
                          <button 
                            key={pos}
                            onClick={() => updateSelected({ labelPosition: pos })}
                            className={`w-8 h-8 rounded-md transition-all flex items-center justify-center ${selectedShape.labelPosition === pos ? 'bg-indigo-600 shadow-lg' : 'hover:bg-zinc-800'}`}
                          >
                            <div className={`w-1.5 h-1.5 rounded-full ${selectedShape.labelPosition === pos ? 'bg-white' : 'bg-zinc-700'}`} />
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                <div className="space-y-3 pt-2 border-t border-zinc-800">
                  <div className="flex items-center justify-between">
                    <label className="text-[10px] font-bold text-zinc-500 block uppercase">Fill Colors</label>
                    <button onClick={addColorEntry} className="text-indigo-400 hover:text-indigo-300 text-[10px] font-bold uppercase flex items-center gap-1"><Plus size={12} /> Add</button>
                  </div>
                  <div className="space-y-3">
                    {selectedShape.colors.map(color => (
                      <div key={color.id} className="bg-zinc-950 p-4 rounded-xl border border-zinc-800 shadow-sm space-y-3">
                        <div className="flex items-center justify-between">
                            <select value={color.globalColorId} onChange={e => updateColorEntry(color.id, { globalColorId: e.target.value })} className="bg-transparent text-xs font-bold text-zinc-200 focus:outline-none">
                              {globalColors.map(gc => <option key={gc.id} value={gc.id} className="bg-zinc-900">{gc.name}</option>)}
                            </select>
                            <button onClick={() => removeColorEntry(color.id)} disabled={selectedShape.colors.length <= 1} className="text-zinc-700 hover:text-red-500 disabled:opacity-0 p-1"><Trash2 size={14} /></button>
                        </div>
                        <div className="space-y-1">
                            <div className="flex justify-between items-center text-[10px] font-bold uppercase text-zinc-500">
                                <span>{selectedShape.fillMode === FillMode.UNIFORM ? 'Weight' : 'Anchor'}</span>
                                <span className="text-indigo-400">{selectedShape.fillMode === FillMode.UNIFORM ? color.weight : `${color.position}%`}</span>
                            </div>
                            <input 
                              type={selectedShape.fillMode === FillMode.UNIFORM ? 'number' : 'range'} 
                              value={selectedShape.fillMode === FillMode.UNIFORM ? color.weight : color.position} 
                              onChange={e => updateColorEntry(color.id, selectedShape.fillMode === FillMode.UNIFORM ? { weight: parseInt(e.target.value) || 1 } : { position: parseInt(e.target.value) })}
                              className="w-full bg-zinc-900 border-zinc-800 rounded px-2 py-1 accent-indigo-500 text-xs font-bold"
                            />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          ) : (
              <div className="bg-zinc-950 border border-zinc-800 p-6 rounded-2xl text-center">
                  <p className="text-zinc-500 text-sm font-medium">Select a shape on the paper to edit its properties.</p>
              </div>
          )}
        </div>

        <div className="mt-auto p-6 border-t border-zinc-800 bg-zinc-950/50">
          <button onClick={exportSVG} className="w-full flex items-center justify-center gap-2 bg-indigo-600 hover:bg-indigo-500 text-white font-bold py-4 px-4 rounded-2xl transition-all shadow-xl active:scale-[0.98]"><Download size={20} /> Export SVG</button>
        </div>
      </aside>

      {/* Shortcuts Help */}
      <div className="fixed bottom-6 left-6 flex flex-col items-start gap-2 pointer-events-none z-40 opacity-50 hover:opacity-100 transition-opacity">
          <div className="bg-zinc-900/80 backdrop-blur px-3 py-2 rounded-lg border border-zinc-800 text-[9px] text-zinc-500 font-bold shadow-2xl uppercase">Hold Shift/Tab for snap-scale</div>
          <div className="bg-zinc-900/80 backdrop-blur px-3 py-2 rounded-lg border border-zinc-800 text-[9px] text-zinc-500 font-bold shadow-2xl uppercase">Subtract removes fill segments</div>
      </div>
    </div>
  );
};

const ToolbarButton: React.FC<{ icon: React.ReactNode, active: boolean, onClick: () => void, tooltip: string }> = ({ icon, active, onClick, tooltip }) => (
    <button onClick={onClick} title={tooltip} className={`p-3 rounded-xl transition-all duration-200 flex items-center justify-center ${active ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-500/20' : 'text-zinc-500 hover:bg-zinc-800 hover:text-zinc-200'}`}>{icon}</button>
);

const FillTypeBtn: React.FC<{ active: boolean, onClick: () => void, icon: React.ReactNode, label: string }> = ({ active, onClick, icon, label }) => (
  <button onClick={onClick} className={`flex-1 flex flex-col items-center gap-1 p-2 rounded-lg transition-all duration-200 ${active ? 'bg-zinc-800 text-indigo-400 shadow-sm' : 'text-zinc-600 hover:text-zinc-400'}`}>{icon}<span className="text-[9px] font-bold uppercase">{label}</span></button>
);

const ModeBtn: React.FC<{ active: boolean, onClick: () => void, icon: React.ReactNode, label: string }> = ({ active, onClick, icon, label }) => (
  <button onClick={onClick} className={`flex-1 flex flex-col items-center gap-1 p-2 rounded-lg transition-all duration-200 ${active ? 'bg-zinc-800 text-indigo-400 shadow-sm' : 'text-zinc-600 hover:text-zinc-400'}`}>{icon}<span className="text-[9px] font-bold uppercase">{label}</span></button>
);

const CanvasInput: React.FC<{ label: string, value: number, onChange: (v: number) => void }> = ({ label, value, onChange }) => (
  <div>
    <label className="text-[10px] font-bold text-zinc-500 mb-1 block uppercase tracking-tighter">{label}</label>
    <input 
      type="number" step="0.1" value={value} 
      onChange={e => onChange(parseFloat(e.target.value) || 0)} 
      className="w-full px-3 py-2 bg-zinc-950 border border-zinc-800 rounded-lg text-sm font-bold text-zinc-200 focus:ring-1 focus:ring-indigo-500 focus:border-indigo-500 outline-none transition-all" 
    />
  </div>
);

export default App;
