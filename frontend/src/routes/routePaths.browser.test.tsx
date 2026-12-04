import { describe, it, expect } from 'vitest';

import * as routePaths from './routePaths';

describe('routePaths', () => {
  it('getMenuEntries returns the dashboard and ported FREP screens for non-admin', () => {
    const entries = routePaths.getMenuEntries(['FREP_EDITOR']);
    expect(Array.isArray(entries)).toBe(true);
    expect(entries.some((e) => e.id === 'Dashboard')).toBe(true);
    expect(entries.some((e) => e.id === 'District Random List')).toBe(true);
    expect(entries.some((e) => e.id === 'Accepted Sites')).toBe(true);
    expect(entries.some((e) => e.id === 'Checklist Search')).toBe(true);
    // Client search is a sub-search launched from Checklist Search (matching legacy FREP410), not a
    // standalone menu entry.
    expect(entries.some((e) => e.id === 'Client Search')).toBe(false);
    expect(entries.some((e) => e.id === 'Exports')).toBe(true);
    expect(entries.some((e) => e.id === 'Site Details')).toBe(false);
    expect(entries.some((e) => e.id === 'Protocol Checklist')).toBe(false);
    expect(entries.some((e) => e.id === 'Generate Master List')).toBe(false);
  });

  it('getMenuEntries exposes Generate Master List to FREP_MASTER_LIST_ADMIN only', () => {
    expect(
      routePaths
        .getMenuEntries(['FREP_MASTER_LIST_ADMIN'])
        .some((e) => e.id === 'Generate Master List'),
    ).toBe(true);
    // Administrators were taken off the Master List.
    expect(
      routePaths
        .getMenuEntries(['FREP_ADMINISTRATOR'])
        .some((e) => e.id === 'Generate Master List'),
    ).toBe(false);
  });

  it('getMenuEntries gives a Master List-only user the Master List and Random List only', () => {
    const ids = routePaths.getMenuEntries(['FREP_MASTER_LIST_ADMIN']).map((e) => e.id);
    expect(ids).toEqual(['Dashboard', 'District Random List', 'Generate Master List']);
  });

  it('keeps /offline reachable while hiding its menu entry from a Master List-only user', () => {
    const offline = routePaths.PROTECTED_ROUTES.find((r) => r.path === '/offline');
    // No route gate: it serves copies already on the device, so it must never bounce anyone.
    expect(offline?.roles).toBeUndefined();
    expect(routePaths.getMenuEntries(['FREP_EDITOR']).map((e) => e.id)).toContain(
      'Offline Checklists',
    );
  });

  it('getMenuEntries keeps the site screens for every site role', () => {
    for (const role of ['FREP_ADMINISTRATOR', 'FREP_EDITOR', 'FREP_CHR_EDITOR']) {
      const ids = routePaths.getMenuEntries([role]).map((e) => e.id);
      expect(ids, role).toContain('Offline Checklists');
      expect(ids, role).toEqual(
        expect.arrayContaining([
          'District Random List',
          'Accepted Sites',
          'Checklist Search',
          'Exports',
        ]),
      );
    }
  });

  it('gates every site page route, not just its menu entry', () => {
    // A direct link to a site page must bounce a Master List-only user, not render a page of 403s.
    const byPath = new Map(routePaths.PROTECTED_ROUTES.map((r) => [r.path, r]));
    expect(byPath.get('/random-list')?.roles).toEqual([
      'FREP_ADMINISTRATOR',
      'FREP_EDITOR',
      'FREP_CHR_EDITOR',
      'FREP_MASTER_LIST_ADMIN',
    ]);
    for (const path of [
      '/accepted-sites',
      '/add-target-site',
      '/site-detail/new',
      '/site-detail/:id',
      '/search/checklists',
      '/exports',
    ]) {
      expect(byPath.get(path)?.roles, path).toEqual([
        'FREP_ADMINISTRATOR',
        'FREP_EDITOR',
        'FREP_CHR_EDITOR',
      ]);
    }
  });

  it('getPublicRoutes returns the unauthenticated route set', () => {
    const result = routePaths.getPublicRoutes();
    expect(result.some((r) => r.id === 'Landing')).toBe(true);
    expect(result.some((r) => r.id === 'Unauthorized')).toBe(true);
    expect(result.some((r) => r.id === 'Not Found')).toBe(true);
  });

  it('getProtectedRoutes returns protected and system routes', () => {
    const result = routePaths.getProtectedRoutes();
    expect(Array.isArray(result)).toBe(true);
    expect(result.some((r) => r.id === 'Dashboard')).toBe(true);
  });

  it('getNoRoleRoutes returns the unauthorized route plus a catch-all redirect', () => {
    const result = routePaths.getNoRoleRoutes();
    expect(result.some((r) => r.id === 'Unauthorized')).toBe(true);
    expect(result.some((r) => r.path === '*')).toBe(true);
    expect(result.some((r) => r.id === 'Dashboard')).toBe(false);
  });
});
