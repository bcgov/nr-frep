import { describe, expect, it } from 'vitest';

import { isGenerationOpen } from './masterListGeneration';

// BC's UTC offset depends on the runtime's tz database: UTC-8 in winter under older data (PST),
// UTC-7 all year from tzdata 2026e (permanent daylight time). Pacific midnight on Jan 1 is therefore
// 08:00Z or 07:00Z. These instants sit on the same side of midnight under either rule, so the tests
// hold on any Node version; the hour in between is deliberately not asserted.
describe('isGenerationOpen', () => {
  it('stays closed through December 31 of the prior year, Pacific time', () => {
    // 06:59Z on Jan 1 is 22:59 (UTC-8) or 23:59 (UTC-7) on Dec 31 in Vancouver.
    expect(isGenerationOpen('2027', new Date('2027-01-01T06:59:00Z'))).toBe(false);
    expect(isGenerationOpen('2027', new Date('2026-12-03T12:00:00Z'))).toBe(false);
  });

  it('opens on January 1 Pacific', () => {
    // 08:00Z on Jan 1 is 00:00 (UTC-8) or 01:00 (UTC-7) on Jan 1 in Vancouver.
    expect(isGenerationOpen('2027', new Date('2027-01-01T08:00:00Z'))).toBe(true);
    expect(isGenerationOpen('2026', new Date('2026-12-03T12:00:00Z'))).toBe(true);
  });

  it('is closed for a blank or non-numeric year', () => {
    expect(isGenerationOpen('', new Date('2027-06-01T12:00:00Z'))).toBe(false);
    expect(isGenerationOpen('abcd', new Date('2027-06-01T12:00:00Z'))).toBe(false);
  });
});
