## Revisió de Disseny (UI/UX) - Mestral [RESOLT]

**1. Il·luminació Creuada (Crosshair) massa feble** — ✅ **RESOLT**
- S'ha canviat la il·luminació a `bg-indigo-50/50` per a la línia/columna beam i `bg-indigo-100/80 ring-2 ring-indigo-400/50` a la cel·la activa creuada (a `GradingGrid.tsx`), garantint visibilitat en pantalles amb poc contrast.

**2. Navegació per Teclat Incompleta (UX Excel)** — ✅ **RESOLT**
- S'ha implementat `handleCellNavigate` a `GradingGrid.tsx` amb suport per a `Enter` (baixa a l'alumne següent immediatament), fletxes de direcció (`Up`, `Down`, `Left`, `Right`) i `Tab`, desplaçant la vista automàticament mitjançant `rowVirtualizer.scrollToIndex`.

**3. Contrast i Jerarquia Tipogràfica** — ✅ **RESOLT**
- Els noms dels alumnes ara tenen màxim pes i visibilitat (`font-extrabold text-sm text-slate-900`) i el GestIB queda en font mono discreta i reduïda (`text-[9px] text-slate-400 font-mono`).
- Les cel·les de nota calculada / final tenen estil diferenciat amb fons tintat suau (`bg-cyan-50/20` o `bg-emerald-100/70`).

**4. Alineació Vertical i Mides (Tabular Nums)** — ✅ **RESOLT**
- S'ha aplicat `tabular-nums` tant als inputs com a les etiquetes de nota a `NumericCell.tsx` i `GradingGrid.tsx` perquè els nombres decimals mantinguin la mateixa amplada i no ballin.

**5. Indicador de Desar (Feedback Instantani)** — ✅ **RESOLT**
- S'ha implementat l'estat `isSaving` i `savingKeys`. En desar una nota es mostra un flaix verd suau (`bg-emerald-50/80 ring-2 ring-emerald-400/70`) durant 1,2 segons confirmant que la nota ha quedat guardada a IndexedDB.
