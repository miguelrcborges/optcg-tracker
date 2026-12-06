import { describe, expect, it } from 'vitest';
import {
  BUNDLED_LEADERS,
  isNewLeader,
  leaderMatchesQuery,
} from './leaders';

describe('bundled leaders', () => {
  it('includes newly released OP-18 & EB-05 and revealed ST-37/ST-38/EB-06 leaders', () => {
    const byId = new Map(BUNDLED_LEADERS.map((leader) => [leader.id, leader]));

    const expected: Array<[string, string, string[], boolean]> = [
      ['EB05-010', 'Nico Robin', ['Green', 'Yellow'], false],
      ['OP18-001', 'Karoo', ['Red', 'Blue'], false],
      ['OP18-021', 'Franky', ['Green', 'Purple'], false],
      ['OP18-022', 'Monkey D. Luffy', ['Green'], false],
      ['OP18-041', 'Ms. All Sunday', ['Blue'], false],
      ['OP18-060', 'Saint Gunko', ['Purple', 'Black'], false],
      ['OP18-079', 'Spandam', ['Black', 'Yellow'], false],
      ['ST37-001', 'Monkey D. Luffy', ['Red', 'Blue'], true],
      ['ST38-001', 'Mr. 0 (Crocodile)', ['Blue', 'Black'], true],
      ['EB06-001', 'Monkey D. Luffy', ['Red', 'Black'], true],
    ];

    for (const [id, name, colors, revealed] of expected) {
      const leader = byId.get(id);
      expect(leader, `missing ${id}`).toBeDefined();
      expect(leader?.name).toBe(name);
      expect(leader?.colors).toEqual(colors);
      expect(Boolean(leader?.revealed)).toBe(revealed);
      expect(isNewLeader(leader!)).toBe(true);
    }
  });

  it('matches queries by card id, alias, and revealed status', () => {
    const croc = BUNDLED_LEADERS.find((l) => l.id === 'ST38-001')!;
    const franky = BUNDLED_LEADERS.find((l) => l.id === 'OP18-021')!;

    expect(leaderMatchesQuery(croc, 'ST38-001')).toBe(true);
    expect(leaderMatchesQuery(croc, 'crocodile')).toBe(true);
    expect(leaderMatchesQuery(croc, 'mr 0')).toBe(true);
    expect(leaderMatchesQuery(croc, 'revealed')).toBe(true);
    expect(leaderMatchesQuery(franky, 'OP18-021')).toBe(true);
    expect(leaderMatchesQuery(franky, 'revealed')).toBe(false);
  });
});
