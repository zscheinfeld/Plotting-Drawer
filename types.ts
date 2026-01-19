
export enum ToolType {
  SELECT = 'SELECT',
  RECT = 'RECT',
  OVAL = 'OVAL',
  POLY = 'POLY',
  DRAG = 'DRAG',
  PAN = 'PAN',
  SUBTRACT = 'SUBTRACT'
}

export enum FillType {
  HORIZONTAL = 'HORIZONTAL',
  VERTICAL = 'VERTICAL',
  RADIAL = 'RADIAL'
}

export enum FillMode {
  UNIFORM = 'UNIFORM',
  GRADUAL = 'GRADUAL'
}

export enum LabelPosition {
  TOP_LEFT = 'TOP_LEFT',
  TOP = 'TOP',
  TOP_RIGHT = 'TOP_RIGHT',
  LEFT = 'LEFT',
  CENTER = 'CENTER',
  RIGHT = 'RIGHT',
  BOTTOM_LEFT = 'BOTTOM_LEFT',
  BOTTOM = 'BOTTOM',
  BOTTOM_RIGHT = 'BOTTOM_RIGHT'
}

export interface GlobalColor {
  id: string;
  name: string;
  hex: string;
}

export interface ColorEntry {
  id: string;
  globalColorId: string; // Reference to GlobalColor
  weight: number;
  position: number; // 0-100 for gradual fill
}

export interface Shape {
  id: string;
  type: ToolType.RECT | ToolType.OVAL | ToolType.POLY;
  x: number;
  y: number;
  width: number;
  height: number;
  points?: { x: number; y: number }[]; // For polygons
  fillType: FillType;
  fillMode: FillMode;
  spacing: number; // uniform in mm
  startDensity: number; // gradual start spacing in mm
  endDensity: number; // gradual end spacing in mm
  colors: ColorEntry[];
  rotation: number;
  // Label properties
  showLabel: boolean;
  labelPosition: LabelPosition;
  labelFontSize: number; // in mm
  labelMargin: number; // in mm
  // Subtract feature
  holes: Shape[];
}

export interface CanvasSettings {
  widthInches: number;
  heightInches: number;
  gridResolution: number; // mm
  simulateInk: boolean;
}
