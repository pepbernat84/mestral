# Mestral · Quadern docent

Quadern de notes per a mestres i professorat de les Illes Balears: graella de notes amb
mitjanes ponderades i per categories, importació de la llista del GestIB, rúbriques,
plànol d'aula, equips cooperatius, assistència, horari i programació, diari d'aula, icones de seguiment, fotos i
PDF adjunts, marcatge de l'alumnat NESE, co-tutoria i butlletins per a les famílies.

Les dades no surten de l'ordinador del docent: es desen al navegador (IndexedDB) i, si
el docent ho vol, al seu propi Google Drive. No hi ha servidor de dades.

- Aplicació: <https://mestral.online>
- Què és: <https://mestral.online/info>
- Contacte: contacte@mestral.online

## Desenvolupament

```bash
npm ci
npm run dev        # servidor de desenvolupament
npm test           # proves unitàries (inclou una simulació de sincronització entre dispositius)
npm run build      # compilació (dist/)
npm run smoke      # prova de fum en un navegador real (cal haver compilat)
npm run sync-test  # sincronització entre dos «ordinadors» amb un Google Drive fals
npm run manual     # regenera el PDF del manual a partir de public/manual-docent-mestral.html
```

Desplegament: [DESPLEGAMENT.md](DESPLEGAMENT.md). Apps: [IOS.md](IOS.md),
[DESKTOP.md](DESKTOP.md). Feina pendent i decisions: [PENDENTS.md](PENDENTS.md).

## Llicència

Copyright (C) 2026 Josep Bernat Sánchez Moner

Mestral és programari lliure: el podeu redistribuir i modificar d'acord amb els termes
de la **GNU Affero General Public License** publicada per la Free Software Foundation,
versió 3 o (a la vostra elecció) qualsevol versió posterior. Vegeu [LICENSE](LICENSE).

En resum: el podeu fer servir per a qualsevol finalitat, estudiar-lo, modificar-lo i
compartir-lo; si en publiqueu una versió modificada (també si l'oferiu com a servei web),
n'heu de compartir el codi amb la mateixa llicència.

La llicència no inclou el nom ni el logotip de Mestral: una versió modificada s'ha de
publicar amb un altre nom.

Mestral inclou llibreries d'altres projectes lliures, cadascuna amb la seva llicència
(MIT, Apache-2.0, MPL-2.0, OFL-1.1…): vegeu
[public/llicencies-tercers.txt](public/llicencies-tercers.txt), que es regenera a cada
compilació (`scripts/third-party-licenses.mjs`).
