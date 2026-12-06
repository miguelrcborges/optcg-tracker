import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import {
  CalendarDays,
  ChevronRight,
  MapPin,
  Plus,
  Trophy,
} from 'lucide-react';
import { useData } from '../context/DataContext';
import { formatEventDate } from '../lib/dates';
import { formatPercent, formatRecord, summarize } from '../lib/stats';
import { leaderGradient } from '../lib/leaders';
import { formatOrdinal, getPlacingTone } from '../lib/placing';
import { EmptyState } from '../components/EmptyState';
import { ColorDots, LeaderImage } from '../components/LeaderImage';
import { PageHeader } from '../components/PageHeader';
import { PlacingDisplay } from '../components/PlacingBadge';
import { RecordBar } from '../components/ResultBadge';
import { StatCard } from '../components/StatCard';

export function TournamentsPage() {
  const { data, leaderMap } = useData();

  const tournaments = useMemo(
    () =>
      [...data.tournaments].sort(
        (a, b) =>
          b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt),
      ),
    [data.tournaments],
  );

  const matchesByTournament = useMemo(() => {
    const map = new Map<string, typeof data.matches>();
    for (const match of data.matches) {
      const group = map.get(match.tournamentId);
      if (group) {
        group.push(match);
      } else {
        map.set(match.tournamentId, [match]);
      }
    }
    return map;
  }, [data.matches]);

  const careerRecord = useMemo(() => summarize(data.matches), [data.matches]);

  const bestFinish = useMemo(() => {
    let best: { placing: number; playerCount?: number } | null = null;
    for (const tournament of data.tournaments) {
      if (tournament.placing === undefined) continue;
      const isBetter =
        !best ||
        tournament.placing < best.placing ||
        (tournament.placing === best.placing &&
          (tournament.playerCount ?? 0) > (best.playerCount ?? 0));
      if (isBetter) {
        best = {
          placing: tournament.placing,
          playerCount: tournament.playerCount,
        };
      }
    }
    return best;
  }, [data.tournaments]);

  const bestFinishTone = bestFinish
    ? getPlacingTone(bestFinish.placing, bestFinish.playerCount)
    : 'neutral';

  const bestFinishValueClass =
    bestFinishTone === 'gold'
      ? 'text-gold-200'
      : bestFinishTone === 'silver'
        ? 'text-silver-200'
        : bestFinishTone === 'bronze'
          ? 'text-bronze-200'
          : 'text-mist-100';

  return (
    <div>
      <PageHeader
        eyebrow="Captain’s log"
        title="Tournaments"
        description="Every event, every leader, every round. Log results after each match and let the ledger do the counting."
        action={
          <Link to="/tournaments/new" className="btn-primary">
            <Plus className="size-4" />
            <span className="hidden sm:inline">New tournament</span>
            <span className="sm:hidden">New</span>
          </Link>
        }
      />

      {tournaments.length === 0 ? (
        <EmptyState
          icon={<Trophy className="size-6" />}
          title="The log is empty"
          description="Start with the event you played last. Add your leader, then log each round as you go — or all at once afterwards."
          action={
            <Link to="/tournaments/new" className="btn-primary">
              <Plus className="size-4" />
              Create your first tournament
            </Link>
          }
        />
      ) : (
        <>
          <section className="mb-5 grid grid-cols-2 gap-2 sm:grid-cols-4 sm:gap-3 animate-rise-in">
            <StatCard
              value={tournaments.length}
              label={tournaments.length === 1 ? 'Event' : 'Events'}
            />
            <StatCard
              value={formatRecord(careerRecord)}
              label="Overall record"
              hint={`${careerRecord.matches} round${careerRecord.matches === 1 ? '' : 's'}`}
            />
            <StatCard
              value={formatPercent(careerRecord.matchWinRate)}
              label="Match win rate"
            />
            <StatCard
              value={
                bestFinish ? (
                  <span className={`inline-flex items-baseline gap-1 ${bestFinishValueClass}`}>
                    <span>{formatOrdinal(bestFinish.placing)}</span>
                    {bestFinish.playerCount !== undefined ? (
                      <span className="text-base font-medium opacity-55">
                        /{bestFinish.playerCount}
                      </span>
                    ) : null}
                  </span>
                ) : (
                  '—'
                )
              }
              label="Best finish"
              hint={
                bestFinish
                  ? 'Across logged events'
                  : 'Add placing on an event'
              }
            />
          </section>

          <div className="grid gap-3 md:grid-cols-2">
            {tournaments.map((tournament, index) => {
              const matches = matchesByTournament.get(tournament.id) ?? [];
              const record = summarize(matches);
              const leader = leaderMap.get(tournament.leaderId);
              const accentGradient = leader
                ? leaderGradient(leader.colors)
                : undefined;

              return (
                <Link
                  key={tournament.id}
                  to={`/tournaments/${tournament.id}`}
                  className="panel group relative overflow-hidden p-4 transition hover:border-white/20 hover:bg-ink-850/90 animate-rise-in"
                  style={{ animationDelay: `${Math.min(index, 8) * 35}ms` }}
                >
                  <div
                    className="pointer-events-none absolute inset-x-0 top-0 h-[2px] opacity-65 transition group-hover:opacity-100"
                    style={{ background: accentGradient }}
                  />
                  <div
                    className="pointer-events-none absolute -right-10 -top-16 size-48 rounded-full opacity-[0.08] blur-2xl transition group-hover:opacity-[0.14]"
                    style={{ background: accentGradient }}
                  />
                  <div className="relative flex items-start gap-4">
                    <LeaderImage
                      leader={leader}
                      className="w-[5.25rem] shrink-0 shadow-lg shadow-black/45"
                      alt=""
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="truncate text-[10px] font-semibold uppercase tracking-[0.14em] text-gold-400/85">
                            {tournament.format || 'Event'}
                          </p>
                          <h2 className="mt-0.5 truncate text-lg font-semibold leading-snug tracking-tight text-mist-100">
                            {tournament.name}
                          </h2>
                        </div>
                        {tournament.placing !== undefined ? (
                          <PlacingDisplay
                            placing={tournament.placing}
                            playerCount={tournament.playerCount}
                            variant="compact"
                          />
                        ) : (
                          <ChevronRight className="mt-1 size-4 shrink-0 text-mist-600 transition group-hover:translate-x-0.5 group-hover:text-mist-300" />
                        )}
                      </div>

                      <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-mist-500">
                        <span className="inline-flex items-center gap-1">
                          <CalendarDays className="size-3" />
                          {formatEventDate(tournament.date)}
                        </span>
                        {tournament.location ? (
                          <span className="inline-flex items-center gap-1">
                            <MapPin className="size-3" />
                            {tournament.location}
                          </span>
                        ) : null}
                      </div>

                      <div className="mt-3 flex items-baseline gap-2">
                        {record.matches > 0 ? (
                          <span className="text-sm font-bold tabular-nums text-mist-100">
                            {formatRecord(record)}
                          </span>
                        ) : null}
                        <span className="whitespace-nowrap text-[11px] text-mist-500">
                          {record.matches} round{record.matches === 1 ? '' : 's'}
                        </span>
                        {record.matches > 0 ? (
                          <span className="ml-auto shrink-0 text-[11px] tabular-nums text-mist-500">
                            {record.gamesWon}–{record.gamesLost} games
                          </span>
                        ) : null}
                      </div>

                      <div className="mt-2">
                        <RecordBar record={record} />
                      </div>

                      <div className="mt-2 flex items-center justify-between gap-2 text-[11px]">
                        <span className="inline-flex min-w-0 items-center gap-1.5 text-mist-400">
                          {leader ? <ColorDots colors={leader.colors} /> : null}
                          <span className="truncate">
                            {leader?.name ?? 'Unknown leader'}
                          </span>
                          {leader?.setCode ? (
                            <span className="shrink-0 text-mist-600">
                              {leader.setCode}
                            </span>
                          ) : null}
                        </span>
                      </div>
                    </div>
                  </div>
                </Link>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}
