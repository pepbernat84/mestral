/**
 * src/types/gestib.ts
 * Types for GestIB Excel/CSV parsing and student import
 */

export interface GestibRawRow {
  gestibId?: string;
  rawFullName: string; // e.g. "GARCIA PONS, MARC" or "PONS, MIQUEL"
  groupName?: string;
  email?: string;
  rowNumber: number;
}

export interface GestibParsedStudent {
  gestibId?: string;
  firstSurname: string;
  secondSurname?: string;
  name: string;
  fullName: string;
  email?: string;
  isExisting: boolean; // True if matched with an existing student in local DB
  matchedStudentId?: string;
}

export interface GestibImportSummary {
  totalParsed: number;
  newStudentsCount: number;
  updatedStudentsCount: number;
  skippedCount: number;
  students: GestibParsedStudent[];
}
