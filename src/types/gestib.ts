/**
 * src/types/gestib.ts
 * Alumnat llegit d'una llista del GestIB (services/gestib/native-parser.ts)
 */

export interface GestibParsedStudent {
  gestibId?: string;
  firstSurname: string;
  secondSurname?: string;
  name: string;
  fullName: string;
  email?: string;
  isExisting: boolean; // True if matched with an existing student in local DB
  matchedStudentId?: string;
  /** Ja surt abans a la mateixa llista. */
  isRepeated?: boolean;
  /** A la llista venia en majúscules. */
  wasShouting?: boolean;
}
