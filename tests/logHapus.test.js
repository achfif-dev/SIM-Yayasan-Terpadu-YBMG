import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PREFIKS_LOG_HAPUS, pilihIdLogHapus } from '../lib/logHapus';

describe('ID log hapus (dikenali firestore.rules)', () => {
  it('memakai hapus_<id> bila belum ada', async () => {
    expect(await pilihIdLogHapus('abc', async () => false)).toBe('hapus_abc');
  });
  it('beralih ke varian berikutnya bila ID sebelumnya sudah terpakai', async () => {
    const ada = new Set(['hapus_abc']);
    expect(await pilihIdLogHapus('abc', async (id) => ada.has(id))).toBe('hapus2_abc');
    ada.add('hapus2_abc');
    expect(await pilihIdLogHapus('abc', async (id) => ada.has(id))).toBe('hapus3_abc');
  });
  it('melempar galat bila semua varian sudah terpakai', async () => {
    await expect(pilihIdLogHapus('abc', async () => true)).rejects.toThrow(/dipulihkan/);
  });
  it('varian sama persis dengan yang ditulis di firestore.rules', () => {
    const rules = readFileSync(join(process.cwd(), 'firestore.rules'), 'utf8');
    PREFIKS_LOG_HAPUS.forEach((p) => expect(rules).toContain(`'${p}' + id`));
  });
});
