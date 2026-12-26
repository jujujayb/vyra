/**
 * Release date of the film, with its time zone: '2027-03-01T20:00:00+01:00'.
 * While it is null, the public site says the date is not announced.
 */
export const premiere: string | null = '2026-12-28T17:00:00+01:00';

/** Local preview only: a sample date 30 days ahead, so the countdown can be seen before the real date is set. */
export const shownPremiere = premiere ?? (import.meta.env.DEV ? new Date(Date.now() + 30 * 864e5).toISOString() : null);
