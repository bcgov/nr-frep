/**
 * Business rule: a master list year can't be generated before January 1 of that year, in BC time —
 * the 2027/2028 list (effective year 2027) opens on 2027-01-01. The backend enforces the same rule
 * (MasterListAdminService.validateGenerationWindow).
 */
const currentPacificYear = (now: Date): number =>
  Number(
    new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Vancouver', year: 'numeric' }).format(
      now,
    ),
  );

export const isGenerationOpen = (effectiveYear: string, now: Date = new Date()): boolean => {
  const year = Number(effectiveYear);
  return effectiveYear.trim() !== '' && Number.isInteger(year) && currentPacificYear(now) >= year;
};
