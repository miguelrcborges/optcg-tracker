import type { MatchRecord } from '../lib/stats';

export function RecordBar({ record }: { record: MatchRecord }) {
  const total = record.matches || 1;
  return (
    <div
      className="flex h-1.5 w-full overflow-hidden rounded-full bg-white/10"
      title={`${record.wins} ${record.wins === 1 ? 'win' : 'wins'}, ${record.losses} ${record.losses === 1 ? 'loss' : 'losses'}`}
    >
      <span
        className="h-full bg-emerald-400/90"
        style={{ width: `${(record.wins / total) * 100}%` }}
      />
      <span
        className="h-full bg-crimson-400/85"
        style={{ width: `${(record.losses / total) * 100}%` }}
      />
    </div>
  );
}
