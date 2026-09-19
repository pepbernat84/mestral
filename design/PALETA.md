# Paleta de Mestral

Una regla: **el color diu què significa, no decora.**

| Família Tailwind | Ús | Exemples |
|---|---|---|
| `navy` (#0c2440) | Estructura | Barra lateral, capçalera mòbil, títols, text de les columnes calculades |
| `sky` | Acció i selecció | Botó principal, pestanya activa, enllaços, columna «Mitjana global», nivell AN |
| `slate` | Neutre | Botons secundaris, fons de blocs informatius, vores, text secundari |
| `emerald` | **Només significat positiu** | Nivell AE, flaix «nota desada», «sincronitzat», toast d'èxit |
| `amber` | **Només avís** | Nivell AS, advertències |
| `rose` | **Només negatiu** | Nivell NA, errors, accions destructives |

El logotip té el seu degradat propi (teal → cyan → sky) i és l'únic lloc on apareix.

## Què NO fer

- Un botó verd «perquè és una acció bona» (instal·lar, butlletins…): els botons són `sky` (principal) o `slate` (secundari).
- Un bloc informatiu verd: els blocs informatius són `slate-50` o `sky-50`.
- Una columna verda: verd en una graella de notes vol dir «assolit».
