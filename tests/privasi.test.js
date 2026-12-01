import { describe, it, expect } from 'vitest';
import { KOLEKSI_PUBLIK, kolomEmail } from '../lib/privasi';

describe('pembersihan email admin dari data publik', () => {
  it('hanya menandai stempel yang berisi email', () => {
    expect(kolomEmail({ createdBy: 'a@b.com', updatedBy: 'UID123' })).toEqual(['createdBy']);
    expect(kolomEmail({ createdBy: 'UID1', updatedBy: 'UID2' })).toEqual([]);
    expect(kolomEmail({ createdBy: 'a@b.com', updatedBy: 'c@d.com' })).toEqual(['createdBy', 'updatedBy']);
    expect(kolomEmail(null)).toEqual([]);
  });
  it('mencakup koleksi publik utama termasuk transactions', () => {
    ['transactions', 'announcements', 'events', 'gallery', 'institutions', 'board_members', 'routine_events', 'panitia'].forEach((k) => expect(KOLEKSI_PUBLIK).toContain(k));
  });
});
