import {
  MousePointer2,
  Pencil,
  Eraser,
  Ruler,
  PenTool,
  Grid2x2,
  ScanLine,
} from "lucide-react";

export const modes = [
  { id: "select", label: "Select", icon: MousePointer2 },
  { id: "surface", label: "Surface", icon: Pencil },
  { id: "plane", label: "3D plane", icon: Grid2x2 },
  { id: "view", label: "View", icon: ScanLine },
  { id: "erase", label: "Eraser", icon: Eraser },
  { id: "measure", label: "Measure", icon: Ruler },
  { id: "edit", label: "Edit", icon: PenTool },
];
export const modeById = (id) => modes.find((mode) => mode.id === id);
export const modeName = (id) => modeById(id)?.label;
