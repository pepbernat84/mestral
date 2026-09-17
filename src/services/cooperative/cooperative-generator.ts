/**
 * src/services/cooperative/cooperative-generator.ts
 * Pedagogical Cooperative Group Generator with Kagan Balancing, Role Assignment, and Team Management
 */

import { Student, CooperativeTeam, CooperativeTeamMember, CooperativeRole, DEFAULT_COOPERATIVE_ROLES } from '../../types/models';

export type GroupDivisionMode = 'BY_TEAM_COUNT' | 'BY_TEAM_SIZE';
export type GroupingStrategy = 'RANDOM' | 'BALANCED_KAGAN' | 'HOMOGENEOUS' | 'ALPHABETICAL';

export interface TeamColorPalette {
  id: string;
  name: string;
  bgLight: string;
  badge: string;
  border: string;
  accent: string;
  headerBg: string;
}

export const TEAM_COLOR_PALETTES: TeamColorPalette[] = [
  { id: 'indigo', name: 'Blau marí', bgLight: 'bg-indigo-50/50', badge: 'bg-indigo-100 text-indigo-900 border-indigo-200', border: 'border-indigo-300', accent: 'text-indigo-700', headerBg: 'bg-indigo-600 text-white' },
  { id: 'emerald', name: 'Verd maragda', bgLight: 'bg-emerald-50/50', badge: 'bg-emerald-100 text-emerald-900 border-emerald-200', border: 'border-emerald-300', accent: 'text-emerald-700', headerBg: 'bg-emerald-600 text-white' },
  { id: 'amber', name: 'Taronja càlid', bgLight: 'bg-amber-50/50', badge: 'bg-amber-100 text-amber-950 border-amber-200', border: 'border-amber-300', accent: 'text-amber-800', headerBg: 'bg-amber-600 text-white' },
  { id: 'rose', name: 'Rosa coral', bgLight: 'bg-rose-50/50', badge: 'bg-rose-100 text-rose-900 border-rose-200', border: 'border-rose-300', accent: 'text-rose-700', headerBg: 'bg-rose-600 text-white' },
  { id: 'purple', name: 'Púrpura', bgLight: 'bg-purple-50/50', badge: 'bg-purple-100 text-purple-900 border-purple-200', border: 'border-purple-300', accent: 'text-purple-700', headerBg: 'bg-purple-600 text-white' },
  { id: 'cyan', name: 'Blau cel', bgLight: 'bg-cyan-50/50', badge: 'bg-cyan-100 text-cyan-950 border-cyan-200', border: 'border-cyan-300', accent: 'text-cyan-700', headerBg: 'bg-cyan-600 text-white' },
  { id: 'teal', name: 'Verd blavós', bgLight: 'bg-teal-50/50', badge: 'bg-teal-100 text-teal-950 border-teal-200', border: 'border-teal-300', accent: 'text-teal-700', headerBg: 'bg-teal-600 text-white' },
  { id: 'slate', name: 'Pissarra', bgLight: 'bg-slate-50', badge: 'bg-slate-200 text-slate-800 border-slate-300', border: 'border-slate-300', accent: 'text-slate-700', headerBg: 'bg-slate-700 text-white' },
];

export const CREATIVE_TEAM_NAMES = [
  'Els Falcons',
  'Les Àguiles',
  'Els Dofins',
  'Les Orques',
  'Els Lleons',
  'Els Tigres',
  'Els Llops',
  'Les Guineus',
  'Els Dracs',
  'Els Ocells de Foc',
  'Els Astronautes',
  'Els Exploradors',
];

/**
 * Calculates optimal team count based on student count, division mode, and target number.
 */
export function calculateTargetTeamCount(
  totalStudents: number,
  mode: GroupDivisionMode,
  value: number
): number {
  if (totalStudents <= 1) return 1;

  if (mode === 'BY_TEAM_COUNT') {
    return Math.max(1, Math.min(totalStudents, Math.floor(value)));
  }

  // BY_TEAM_SIZE (e.g. 4 students per team)
  const targetSize = Math.max(2, Math.floor(value));
  return Math.max(1, Math.round(totalStudents / targetSize));
}

/**
 * Core generator function creating cooperative teams according to pedagogical strategy.
 */
export function generateCooperativeTeams(
  students: Student[],
  strategy: GroupingStrategy,
  mode: GroupDivisionMode,
  targetValue: number,
  studentScores?: Record<string, number | null>,
  assignRoles: boolean = true
): CooperativeTeam[] {
  if (students.length === 0) return [];

  const teamCount = calculateTargetTeamCount(students.length, mode, targetValue);

  // Initialize empty teams
  const teams: CooperativeTeam[] = Array.from({ length: teamCount }).map((_, idx) => {
    const color = TEAM_COLOR_PALETTES[idx % TEAM_COLOR_PALETTES.length].id;
    const creativeName = idx < CREATIVE_TEAM_NAMES.length ? `Equip ${idx + 1}: ${CREATIVE_TEAM_NAMES[idx]}` : `Equip ${idx + 1}`;
    return {
      id: `team_${Date.now()}_${idx + 1}`,
      name: creativeName,
      color,
      members: [],
    };
  });

  const studentsCopy = [...students];

  switch (strategy) {
    case 'RANDOM': {
      // Fisher-Yates random shuffle
      for (let i = studentsCopy.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [studentsCopy[i], studentsCopy[j]] = [studentsCopy[j], studentsCopy[i]];
      }
      // Deal like cards across teams
      studentsCopy.forEach((s, idx) => {
        teams[idx % teamCount].members.push({ studentId: s.id });
      });
      break;
    }

    case 'BALANCED_KAGAN': {
      // Kagan heterogeneous grouping using snake distribution:
      // Sort students by score descending (high to low). Missing scores default to 5.0.
      const scores = studentScores || {};
      studentsCopy.sort((a, b) => {
        const sA = scores[a.id] ?? 5.0;
        const sB = scores[b.id] ?? 5.0;
        return sB - sA;
      });

      // Snake deal:
      // Round 0: team 0 -> team N-1
      // Round 1: team N-1 -> team 0
      // Round 2: team 0 -> team N-1 ...
      studentsCopy.forEach((student, index) => {
        const round = Math.floor(index / teamCount);
        const posInRound = index % teamCount;
        const targetTeamIndex = round % 2 === 0 ? posInRound : teamCount - 1 - posInRound;
        teams[targetTeamIndex].members.push({ studentId: student.id });
      });
      break;
    }

    case 'HOMOGENEOUS': {
      // Group students with similar performance together
      const scores = studentScores || {};
      studentsCopy.sort((a, b) => {
        const sA = scores[a.id] ?? 5.0;
        const sB = scores[b.id] ?? 5.0;
        return sB - sA;
      });

      const baseSize = Math.floor(studentsCopy.length / teamCount);
      const remainder = studentsCopy.length % teamCount;

      let currentIndex = 0;
      for (let t = 0; t < teamCount; t++) {
        const currentTeamSize = baseSize + (t < remainder ? 1 : 0);
        for (let m = 0; m < currentTeamSize; m++) {
          if (currentIndex < studentsCopy.length) {
            teams[t].members.push({ studentId: studentsCopy[currentIndex].id });
            currentIndex++;
          }
        }
      }
      break;
    }

    case 'ALPHABETICAL': {
      // Sort alphabetically by first surname, then name
      studentsCopy.sort((a, b) => {
        const sA = `${a.firstSurname} ${a.name}`.toLowerCase();
        const sB = `${b.firstSurname} ${b.name}`.toLowerCase();
        return sA.localeCompare(sB);
      });

      studentsCopy.forEach((s, idx) => {
        teams[idx % teamCount].members.push({ studentId: s.id });
      });
      break;
    }
  }

  // Optionally assign cooperative roles without duplicates in each team
  if (assignRoles) {
    return assignRolesToTeams(teams);
  }

  return teams;
}

/**
 * Assigns official cooperative roles (Coordinator, Spokesperson, Secretary, Materials)
 * to members of each team without repetition.
 */
export function assignRolesToTeams(teams: CooperativeTeam[]): CooperativeTeam[] {
  const roleCodes: CooperativeRole[] = DEFAULT_COOPERATIVE_ROLES.map(r => r.code);

  return teams.map(team => {
    // Shuffle the available roles for variety
    const shuffledRoles = [...roleCodes].sort(() => Math.random() - 0.5);

    const updatedMembers: CooperativeTeamMember[] = team.members.map((member, idx) => {
      // Assign unique role for up to 4 members; if team has 5+ members, wrap around
      const assignedRole = shuffledRoles[idx % shuffledRoles.length];
      return {
        ...member,
        role: assignedRole,
      };
    });

    return {
      ...team,
      members: updatedMembers,
    };
  });
}

/**
 * Helper to get role option object by code.
 */
export function getRoleOption(roleCode?: CooperativeRole) {
  if (!roleCode) return null;
  return DEFAULT_COOPERATIVE_ROLES.find(r => r.code === roleCode) || {
    code: roleCode,
    label: roleCode,
    shortLabel: roleCode,
    icon: 'user',
    description: 'Membre de l\'equip cooperatiu',
  };
}

/**
 * Helper to get color palette by ID.
 */
export function getTeamColorPalette(colorId: string): TeamColorPalette {
  return TEAM_COLOR_PALETTES.find(c => c.id === colorId) || TEAM_COLOR_PALETTES[0];
}
