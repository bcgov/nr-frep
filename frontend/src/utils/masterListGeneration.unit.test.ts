import { describe, expect, it } from 'vitest';

import { isGenerationOpen } from './masterListGeneration';

describe('isGenerationOpen', () => {
  it('stays closed through December 31 of the prior year, Pacific time', () => {
    // 23:59 PST on Dec 31 is already 07:59 UTC on Jan 1 — must still be closed.
    expect(isGenerationOpen('2027', new Date('2027-01-01T07:59:00Z'))).toBe(false);
    expect(isGenerationOpen('2027', new Date('2026-12-03T12:00:00Z'))).toBe(false);
  });

  it('opens at midnight January 1 Pacific', () => {
    expect(isGenerationOpen('2027', new Date('2027-01-01T08:00:00Z'))).toBe(true);
    expect(isGenerationOpen('2026', new Date('2026-12-03T12:00:00Z'))).toBe(true);
  });

  it('is closed for a blank or non-numeric year', () => {
    expect(isGenerationOpen('', new Date('2027-06-01T12:00:00Z'))).toBe(false);
    expect(isGenerationOpen('abcd', new Date('2027-06-01T12:00:00Z'))).toBe(false);
  });
});
