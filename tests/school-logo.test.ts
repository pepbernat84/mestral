/**
 * tests/school-logo.test.ts — logotip del centre al butlletí.
 */
import { check } from './helpers';
import { fitWithin, isValidLogo, LOGO_MAX_WIDTH, LOGO_MAX_HEIGHT } from '../src/services/reports/school-logo';
import { validateSyncPayload } from '../src/services/backup/backup-schema';

check('un logotip gran es redueix sense deformar-lo', (() => {
  const r = fitWithin(3000, 1000);
  return r.width === LOGO_MAX_WIDTH && r.height === 200;
})());
check('un logotip alt i estret queda dins l\'alçada màxima', (() => {
  const r = fitWithin(500, 1000);
  return r.height === LOGO_MAX_HEIGHT && r.width === 120;
})());
check('un logotip petit no s\'amplia', (() => { const r = fitWithin(200, 80); return r.width === 200 && r.height === 80; })());
check('una imatge sense mida no peta', fitWithin(0, 0).width === 0);

check('només es mostren logotips PNG/JPEG/WebP en base64',
  isValidLogo('data:image/png;base64,iVBORw0KGgo=') && isValidLogo('data:image/jpeg;base64,/9j/4AAQ')
  && !isValidLogo('data:image/svg+xml;base64,PHN2Zz4=') && !isValidLogo('javascript:alert(1)')
  && !isValidLogo('https://exemple.cat/logo.png') && !isValidLogo(undefined) && !isValidLogo(42));

{
  const T0 = '2026-12-01T10:00:00.000Z';
  const meta = { createdAt: T0, updatedAt: T0, isDeleted: false };
  const payload = (schoolLogo: string) => ({
    version: 1, groupId: 'g', groupName: '5è', academicYear: '2026-2027', lastSyncedAt: T0, syncedBy: 'a@b.cat', deviceOrigin: 'd',
    entities: { group: { id: 'g', name: '5è', academicYear: '2026-2027', schoolLogo, ...meta }, students: [], grades: [], activities: [] },
  });
  const ok = validateSyncPayload(payload('data:image/png;base64,' + 'A'.repeat(200_000))) as any;
  check('una classe amb logotip se sincronitza i el conserva', ok.success && ok.data.entities.group.schoolLogo.length > 200_000);
  check('un logotip estrany no fa rebutjar la classe (només no es mostra)', (validateSyncPayload(payload('data:text/html;base64,AAAA')) as any).success);
}
