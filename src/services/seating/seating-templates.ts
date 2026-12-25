/**
 * src/services/seating/seating-templates.ts
 * Default presets and custom classroom template persistence
 */

import { ClassroomTemplate, SeatingChartConfig } from '../../types/models';

const STORAGE_KEY = 'nc_custom_classroom_templates';

/** Generate active desk IDs for standard layout presets */
export function generatePresetDesks(
  preset: 'GRID' | 'PAIRS' | 'GROUPS' | 'U_SHAPE',
  rows: number,
  cols: number
): string[] {
  const active: string[] = [];

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const key = `${r}_${c}`;

      if (preset === 'GRID') {
        active.push(key);
      } else if (preset === 'PAIRS') {
        // Pairs of 2 with aisles in between (e.g., cols 0,1 then aisle at 2, cols 3,4 then aisle at 5)
        if (c % 3 !== 2) {
          active.push(key);
        }
      } else if (preset === 'GROUPS') {
        // 2x2 clusters of desks separated by horizontal and vertical aisles
        const inRowGroup = r % 3 !== 2;
        const inColGroup = c % 3 !== 2;
        if (inRowGroup && inColGroup) {
          active.push(key);
        }
      } else if (preset === 'U_SHAPE') {
        // Outer perimeter: left col, right col, and back row (or front row)
        const isLeft = c === 0;
        const isRight = c === cols - 1;
        const isBack = r === rows - 1;
        if (isLeft || isRight || isBack) {
          active.push(key);
        }
      }
    }
  }

  return active;
}

export const DEFAULT_PRESET_TEMPLATES: ClassroomTemplate[] = [
  {
    id: 'preset_grid_5x6',
    name: 'Files Tradicionals (5x6 · 30 taules)',
    rows: 5,
    cols: 6,
    activeDesks: generatePresetDesks('GRID', 5, 6),
    createdAt: '2026-01-01',
  },
  {
    id: 'preset_pairs_5x6',
    name: 'Parelles amb Passadissos (5x6 · 20 taules)',
    rows: 5,
    cols: 6,
    activeDesks: generatePresetDesks('PAIRS', 5, 6),
    createdAt: '2026-01-01',
  },
  {
    id: 'preset_groups_5x6',
    name: 'Illes Cooperatives de 4 (5x6 · 16 taules)',
    rows: 5,
    cols: 6,
    activeDesks: generatePresetDesks('GROUPS', 5, 6),
    createdAt: '2026-01-01',
  },
  {
    id: 'preset_u_shape_5x6',
    name: 'Forma d\'U / Ferradura (5x6 · 14 taules)',
    rows: 5,
    cols: 6,
    activeDesks: generatePresetDesks('U_SHAPE', 5, 6),
    createdAt: '2026-01-01',
  },
];

/** Plànol d'una classe que encara no en té cap de desat. */
export const DEFAULT_SEATING: SeatingChartConfig = {
  rows: 5,
  cols: 6,
  activeDesks: generatePresetDesks('GRID', 5, 6),
  assignments: {},
  templateId: 'preset_grid_5x6',
  templateName: 'Files Tradicionals (5x6)',
  decorations: { doorPosition: 'right-bottom', windowPosition: 'left' },
};

export function getCustomClassroomTemplates(): ClassroomTemplate[] {
  if (typeof window === 'undefined') return [];
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]');
    return Array.isArray(saved) ? saved.filter(t => t && typeof t.id === 'string' && Array.isArray(t.activeDesks)) : [];
  } catch (err) {
    console.warn('[SeatingTemplates] Error loading custom templates:', err);
    return [];
  }
}

export function saveCustomClassroomTemplate(template: ClassroomTemplate): void {
  if (typeof window === 'undefined') return;
  try {
    const current = getCustomClassroomTemplates();
    const existingIndex = current.findIndex(t => t.id === template.id);
    if (existingIndex >= 0) {
      current[existingIndex] = template;
    } else {
      current.unshift(template);
    }
    localStorage.setItem(STORAGE_KEY, JSON.stringify(current));
  } catch (err) {
    console.error('[SeatingTemplates] Error saving custom template:', err);
  }
}

export function deleteCustomClassroomTemplate(templateId: string): void {
  if (typeof window === 'undefined') return;
  try {
    const current = getCustomClassroomTemplates().filter(t => t.id !== templateId);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(current));
  } catch (err) {
    console.error('[SeatingTemplates] Error deleting custom template:', err);
  }
}

export function getAllClassroomTemplates(): ClassroomTemplate[] {
  return [...getCustomClassroomTemplates(), ...DEFAULT_PRESET_TEMPLATES];
}
