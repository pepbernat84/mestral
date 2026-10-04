/**
 * src/components/common/StudentNaming.tsx
 *
 * Format i ordre dels noms de l'alumnat de la classe activa, a l'abast de
 * qualsevol pantalla (graella, fitxa, plànol, assistència, butlletins…).
 * Les regles són a services/students/student-names.ts.
 */

import React, { createContext, useContext } from 'react';
import { studentNamingFor } from '../../services/students/student-names';

type StudentNaming = ReturnType<typeof studentNamingFor>;

const StudentNamingContext = createContext<StudentNaming>(studentNamingFor(null));

export const StudentNamingProvider: React.FC<{ value: StudentNaming; children: React.ReactNode }> = ({ value, children }) => (
  <StudentNamingContext.Provider value={value}>{children}</StudentNamingContext.Provider>
);

/** `display(student)` per mostrar el nom i `compare`/`sort` per ordenar. */
export function useStudentNaming(): StudentNaming {
  return useContext(StudentNamingContext);
}
