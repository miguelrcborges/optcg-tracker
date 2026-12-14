import { describe, expect, it } from 'vitest';
import type { Tournament } from '../types';
import { exportFilename, wrapLines } from './exportImage';

function sampleTournament(overrides: Partial<Tournament> = {}): Tournament {
  return {
    id: 't1',
    name: 'Friday Night Locals #4!',
    date: '2026-12-06',
    leaderId: 'OP18-021',
    createdAt: '2026-12-06T18:00:00.000Z',
    updatedAt: '2026-12-06T18:00:00.000Z',
    ...overrides,
  };
}

describe('exportFilename', () => {
  it('slugifies tournament names cleanly with date and .png extension', () => {
    expect(exportFilename(sampleTournament())).toBe(
      'grand-line-ledger-friday-night-locals-4-2026-12-06.png',
    );
  });

  it('falls back to tournament when name has no ASCII alphanumerics', () => {
    expect(exportFilename(sampleTournament({ name: '!!!' }))).toBe(
      'grand-line-ledger-tournament-2026-12-06.png',
    );
  });
});

describe('wrapLines', () => {
  const mono = (text: string) => text.length;

  it('wraps text across lines and truncates overflow with an ellipsis', () => {
    expect(wrapLines(mono, 'Close game, won the last roll.', 18, 2)).toEqual([
      'Close game, won',
      'the last roll.',
    ]);
    expect(
      wrapLines(mono, 'One two three four five six seven eight nine', 12, 2),
    ).toEqual(['One two', 'three four…']);
  });

  it('returns an empty list for blank notes', () => {
    expect(wrapLines(mono, '   \n  ', 20, 2)).toEqual([]);
  });
});
