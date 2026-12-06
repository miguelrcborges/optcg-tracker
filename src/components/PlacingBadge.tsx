import { Award, Medal, Trophy } from 'lucide-react';
import {
  formatOrdinal,
  getPlacingTone,
  type PlacingTone,
} from '../lib/placing';

interface PlacingDisplayProps {
  placing?: number;
  playerCount?: number;
  /** Compact inline badge for list cards; prominent plaque for the event hero. */
  variant?: 'compact' | 'hero';
  className?: string;
}

const TONE_STYLES: Record<
  PlacingTone,
  {
    surface: string;
    accent: string;
    icon: string;
    ordinal: string;
    total: string;
    meta: string;
  }
> = {
  gold: {
    surface:
      'border-gold-400/35 bg-gradient-to-r from-gold-400/[0.18] via-gold-400/[0.07] to-transparent shadow-[0_8px_24px_-14px_rgba(231,183,95,0.55)]',
    accent: 'bg-gold-300',
    icon: 'text-gold-300 drop-shadow-[0_0_8px_rgba(231,183,95,0.45)]',
    ordinal: 'text-gold-200',
    total: 'text-gold-300/65',
    meta: 'text-gold-300/80',
  },
  silver: {
    surface:
      'border-silver-300/30 bg-gradient-to-r from-silver-200/[0.15] via-silver-300/[0.05] to-transparent shadow-[0_8px_24px_-14px_rgba(194,204,218,0.4)]',
    accent: 'bg-silver-200',
    icon: 'text-silver-200',
    ordinal: 'text-silver-200',
    total: 'text-silver-400/75',
    meta: 'text-silver-300/80',
  },
  bronze: {
    surface:
      'border-bronze-400/35 bg-gradient-to-r from-bronze-400/[0.18] via-bronze-400/[0.06] to-transparent shadow-[0_8px_24px_-14px_rgba(203,138,88,0.4)]',
    accent: 'bg-bronze-300',
    icon: 'text-bronze-300',
    ordinal: 'text-bronze-200',
    total: 'text-bronze-400/75',
    meta: 'text-bronze-300/80',
  },
  neutral: {
    surface: 'border-white/10 bg-white/[0.035]',
    accent: 'bg-mist-500/60',
    icon: 'text-mist-400',
    ordinal: 'text-mist-200',
    total: 'text-mist-500',
    meta: 'text-mist-500',
  },
};

function PlacingIcon({
  tone,
  className,
}: {
  tone: PlacingTone;
  className: string;
}) {
  if (tone === 'gold') return <Trophy className={className} />;
  if (tone === 'silver') return <Award className={className} />;
  if (tone === 'bronze') return <Medal className={className} />;
  return null;
}

function topPercentLabel(placing: number, playerCount?: number): string | null {
  if (!playerCount || playerCount < 1) return null;
  const pct = (placing / playerCount) * 100;
  if (pct > 25) return null;
  const label = pct < 1 ? '<1%' : `${Math.round(pct)}%`;
  return `Top ${label}`;
}

export function PlacingDisplay({
  placing,
  playerCount,
  variant = 'compact',
  className = '',
}: PlacingDisplayProps) {
  if (placing === undefined) return null;

  const tone = getPlacingTone(placing, playerCount);
  const styles = TONE_STYLES[tone];
  const ordinal = formatOrdinal(placing);
  const topLabel = topPercentLabel(placing, playerCount);
  const accessibleLabel = playerCount
    ? `Placed ${ordinal} out of ${playerCount} players`
    : `Placed ${ordinal}`;

  if (variant === 'hero') {
    return (
      <div
        data-placing-tone={tone}
        aria-label={accessibleLabel}
        className={`relative inline-flex items-center gap-2.5 overflow-hidden rounded-xl border py-1.5 pl-3 pr-3.5 ${styles.surface} ${className}`}
      >
        <span
          className={`pointer-events-none absolute inset-y-0 left-0 w-[3px] ${styles.accent}`}
          aria-hidden="true"
        />
        <PlacingIcon tone={tone} className={`size-4 shrink-0 ${styles.icon}`} />
        <span className="flex items-baseline gap-1 tabular-nums leading-none">
          <span className={`text-base font-bold tracking-tight ${styles.ordinal}`}>
            {ordinal}
          </span>
          {playerCount !== undefined ? (
            <span className={`text-xs font-medium ${styles.total}`}>
              / {playerCount}
            </span>
          ) : null}
        </span>
        {topLabel ? (
          <>
            <span className="h-3 w-px bg-white/10" aria-hidden="true" />
            <span
              className={`text-[10px] font-semibold uppercase tracking-[0.12em] ${styles.meta}`}
            >
              {topLabel}
            </span>
          </>
        ) : null}
      </div>
    );
  }

  return (
    <span
      data-placing-tone={tone}
      aria-label={accessibleLabel}
      className={`relative inline-flex shrink-0 items-center gap-1.5 overflow-hidden rounded-lg border py-1 pl-2 pr-2.5 tabular-nums leading-none ${styles.surface} ${className}`}
    >
      <span
        className={`pointer-events-none absolute inset-y-0 left-0 w-[2.5px] ${styles.accent}`}
        aria-hidden="true"
      />
      <PlacingIcon tone={tone} className={`size-3 shrink-0 ${styles.icon}`} />
      <span className="flex items-baseline gap-0.5">
        <span className={`text-xs font-bold tracking-tight ${styles.ordinal}`}>
          {ordinal}
        </span>
        {playerCount !== undefined ? (
          <span className={`text-[10px] font-medium ${styles.total}`}>
            /{playerCount}
          </span>
        ) : null}
      </span>
    </span>
  );
}
