import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  CalendarDays,
  Check,
  Copy,
  Dices,
  Download,
  Flag,
  ImageDown,
  Loader2,
  MapPin,
  Pencil,
  Plus,
  StickyNote,
  Trash2,
} from 'lucide-react';
import { useData } from '../context/DataContext';
import { useToast } from '../context/ToastContext';
import { formatEventDate } from '../lib/dates';
import {
  formatPercent,
  formatRecord,
  getMatchResult,
  sortByRound,
  summarize,
} from '../lib/stats';
import { leaderGradient } from '../lib/leaders';
import { exportFilename, renderTournamentImage } from '../lib/exportImage';
import { EmptyState } from '../components/EmptyState';
import { ColorDots, LeaderImage } from '../components/LeaderImage';
import { Modal } from '../components/Modal';
import { PageHeader } from '../components/PageHeader';
import { PlacingDisplay } from '../components/PlacingBadge';
import { RecordBar } from '../components/ResultBadge';
import { ConfirmDialog } from '../components/ConfirmDialog';
import type { Match } from '../types';

export function TournamentPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { data, leaderMap, deleteTournament, deleteMatch } = useData();
  const { toast } = useToast();
  const [matchToDelete, setMatchToDelete] = useState<Match | null>(null);
  const [deleteEventOpen, setDeleteEventOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [exportBlob, setExportBlob] = useState<Blob | null>(null);
  const [exportUrl, setExportUrl] = useState<string | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);
  const [copied, setCopied] = useState(false);

  const canCopyImage =
    typeof ClipboardItem !== 'undefined' &&
    typeof navigator !== 'undefined' &&
    Boolean(navigator.clipboard?.write);

  const tournament = id
    ? data.tournaments.find((item) => item.id === id)
    : undefined;

  const matches = useMemo(
    () =>
      sortByRound(
        data.matches.filter((match) => match.tournamentId === tournament?.id),
      ),
    [data.matches, tournament?.id],
  );

  useEffect(() => {
    if (!exportOpen || !tournament) {
      setExportBlob(null);
      setExportError(null);
      setExporting(false);
      setCopied(false);
      return;
    }

    let cancelled = false;
    let objectUrl: string | null = null;
    setExporting(true);
    setExportError(null);

    renderTournamentImage({ tournament, matches, leaderMap })
      .then((blob) => {
        if (cancelled) return;
        objectUrl = URL.createObjectURL(blob);
        setExportBlob(blob);
        setExportUrl(objectUrl);
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        setExportError(
          error instanceof Error
            ? error.message
            : 'Could not generate the summary image.',
        );
      })
      .finally(() => {
        if (!cancelled) setExporting(false);
      });

    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
      setExportUrl(null);
    };
  }, [exportOpen, tournament, matches, leaderMap]);

  const record = useMemo(() => summarize(matches), [matches]);
  const firstRecord = useMemo(
    () => summarize(matches.filter((match) => match.firstPlayer === 'me')),
    [matches],
  );
  const secondRecord = useMemo(
    () => summarize(matches.filter((match) => match.firstPlayer === 'opponent')),
    [matches],
  );
  const diceWonRecord = useMemo(
    () => summarize(matches.filter((match) => match.diceWinner === 'me')),
    [matches],
  );

  if (!tournament) {
    return (
      <EmptyState
        title="Event not found"
        description="This tournament may have been deleted, or the link is out of date."
        action={
          <Link to="/" className="btn-primary">
            Back to tournaments
          </Link>
        }
      />
    );
  }

  const leader = leaderMap.get(tournament.leaderId);

  function handleDownloadImage() {
    if (!exportBlob || !exportUrl || !tournament) return;
    const anchor = document.createElement('a');
    anchor.href = exportUrl;
    anchor.download = exportFilename(tournament);
    anchor.click();
    toast('Image downloaded.');
  }

  async function handleCopyImage() {
    if (!exportBlob || !canCopyImage) return;
    try {
      await navigator.clipboard.write([
        new ClipboardItem({ 'image/png': exportBlob }),
      ]);
      setCopied(true);
      toast('Image copied to clipboard.');
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      toast('Could not copy image. Try Download PNG instead.', 'error');
    }
  }

  return (
    <div>
      <PageHeader
        eyebrow={tournament.format || 'Tournament'}
        title={tournament.name}
        backTo="/"
        backLabel="All tournaments"
        action={
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setExportOpen(true)}
              className="btn-secondary px-3 sm:px-4"
              aria-label="Export results image"
              title="Export results image"
            >
              <ImageDown className="size-4" />
              <span className="hidden sm:inline">Export image</span>
            </button>
            <Link
              to={`/tournaments/${tournament.id}/matches/new`}
              className="btn-primary"
            >
              <Plus className="size-4" />
              <span className="hidden sm:inline">Add match</span>
              <span className="sm:hidden">Match</span>
            </Link>
          </div>
        }
      />

      <section className="panel-raised relative overflow-hidden animate-rise-in">
        {leader ? (
          <>
            <div
              className="pointer-events-none absolute inset-x-0 top-0 h-[2px] opacity-85"
              style={{ background: leaderGradient(leader.colors) }}
            />
            <div
              className="pointer-events-none absolute -right-12 -top-20 size-72 rounded-full opacity-[0.12] blur-3xl"
              style={{ background: leaderGradient(leader.colors) }}
            />
          </>
        ) : null}

        <div className="relative p-5 sm:p-6">
          <div className="grid gap-5 md:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] md:items-stretch md:gap-6">
            <div className="flex items-start gap-4 sm:gap-5">
              <LeaderImage
                leader={leader}
                className="w-24 shrink-0 shadow-2xl shadow-black/60 sm:w-32"
              />
              <div className="min-w-0 flex-1">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-mist-400">
                    <span className="inline-flex items-center gap-1">
                      <CalendarDays className="size-3.5" />
                      {formatEventDate(tournament.date)}
                    </span>
                    {tournament.location ? (
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="size-3.5" />
                        {tournament.location}
                      </span>
                    ) : null}
                  </div>
                  <div className="-mr-1.5 -mt-1.5 flex shrink-0 items-center gap-0.5 md:hidden">
                    <Link
                      to={`/tournaments/${tournament.id}/edit`}
                      className="icon-btn size-8"
                      aria-label="Edit event"
                      title="Edit event"
                    >
                      <Pencil className="size-3.5" />
                    </Link>
                    <button
                      type="button"
                      onClick={() => setDeleteEventOpen(true)}
                      className="icon-btn size-8 text-mist-500 hover:text-crimson-300"
                      aria-label="Delete event"
                      title="Delete event"
                    >
                      <Trash2 className="size-3.5" />
                    </button>
                  </div>
                </div>

                <h2 className="mt-2 break-words text-xl font-bold leading-tight tracking-tight text-mist-100 sm:text-2xl">
                  {leader?.name ?? 'Unknown leader'}
                </h2>
                <p className="mt-1.5 flex flex-wrap items-center gap-1.5 text-xs text-mist-400">
                  {leader ? <ColorDots colors={leader.colors} /> : null}
                  <span>{leader?.id ?? leader?.setCode ?? '—'}</span>
                  <span className="text-mist-600">·</span>
                  <span>{leader?.colors.join('/') ?? '—'}</span>
                  {leader?.revealed ? (
                    <span className="badge-revealed">Revealed</span>
                  ) : null}
                </p>

                {tournament.placing !== undefined ? (
                  <div className="mt-3.5">
                    <PlacingDisplay
                      placing={tournament.placing}
                      playerCount={tournament.playerCount}
                      variant="hero"
                    />
                  </div>
                ) : null}
              </div>
            </div>

            <div className="flex flex-col justify-between gap-4 border-t border-white/[0.07] pt-4 md:border-l md:border-t-0 md:pl-6 md:pt-0">
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="flex items-baseline gap-2.5">
                      <span className="text-3xl font-bold leading-none tracking-tight tabular-nums text-mist-100">
                        {formatRecord(record)}
                      </span>
                      <span className="text-sm font-semibold tabular-nums text-mist-400">
                        {formatPercent(record.matchWinRate)}
                      </span>
                    </div>
                    <p className="mt-1.5 text-xs tabular-nums text-mist-500">
                      {record.matches} round{record.matches === 1 ? '' : 's'}
                      <span className="mx-1.5 text-mist-600">·</span>
                      {record.gamesWon}–{record.gamesLost} games
                      {record.gameWinRate !== null
                        ? ` (${formatPercent(record.gameWinRate)})`
                        : ''}
                    </p>
                  </div>

                  <div className="-mr-1.5 -mt-1.5 hidden shrink-0 items-center gap-0.5 md:flex">
                    <Link
                      to={`/tournaments/${tournament.id}/edit`}
                      className="icon-btn size-8"
                      aria-label="Edit event"
                      title="Edit event"
                    >
                      <Pencil className="size-3.5" />
                    </Link>
                    <button
                      type="button"
                      onClick={() => setDeleteEventOpen(true)}
                      className="icon-btn size-8 text-mist-500 hover:text-crimson-300"
                      aria-label="Delete event"
                      title="Delete event"
                    >
                      <Trash2 className="size-3.5" />
                    </button>
                  </div>
                </div>

                <div className="mt-3">
                  <RecordBar record={record} />
                </div>
              </div>

              <dl className="grid grid-cols-3 gap-2 border-t border-white/[0.07] pt-3.5">
                <div>
                  <dt className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-[0.12em] text-mist-500">
                    <Dices className="size-3 text-gold-300/80" />
                    Dice won
                  </dt>
                  <dd className="mt-1 flex items-baseline gap-1.5 tabular-nums">
                    <span className="text-base font-bold text-mist-100">
                      {formatRecord(diceWonRecord)}
                    </span>
                    <span className="text-[11px] text-mist-500">
                      {formatPercent(diceWonRecord.matchWinRate)}
                    </span>
                  </dd>
                </div>

                <div>
                  <dt className="text-[10px] font-semibold uppercase tracking-[0.12em] text-mist-500">
                    Going 1st
                  </dt>
                  <dd className="mt-1 flex items-baseline gap-1.5 tabular-nums">
                    <span className="text-base font-bold text-mist-100">
                      {formatRecord(firstRecord)}
                    </span>
                    <span className="text-[11px] text-mist-500">
                      {formatPercent(firstRecord.matchWinRate)}
                    </span>
                  </dd>
                </div>

                <div>
                  <dt className="text-[10px] font-semibold uppercase tracking-[0.12em] text-mist-500">
                    Going 2nd
                  </dt>
                  <dd className="mt-1 flex items-baseline gap-1.5 tabular-nums">
                    <span className="text-base font-bold text-mist-100">
                      {formatRecord(secondRecord)}
                    </span>
                    <span className="text-[11px] text-mist-500">
                      {formatPercent(secondRecord.matchWinRate)}
                    </span>
                  </dd>
                </div>
              </dl>
            </div>
          </div>
        </div>
      </section>

      {tournament.notes ? (
        <section className="panel mt-3 flex gap-3 p-4 animate-rise-in">
          <StickyNote className="mt-0.5 size-4 shrink-0 text-gold-400/80" />
          <div>
            <p className="section-title">Event notes</p>
            <p className="mt-1.5 whitespace-pre-wrap text-sm leading-relaxed text-mist-300">
              {tournament.notes}
            </p>
          </div>
        </section>
      ) : null}

      <section className="mt-7">
        <div className="mb-3 flex items-end justify-between gap-3">
          <div>
            <h2 className="text-xl font-semibold tracking-tight text-mist-100">Rounds</h2>
            <p className="mt-0.5 text-xs text-mist-500">
              Tap a round to edit it.
            </p>
          </div>
          <Link
            to={`/tournaments/${tournament.id}/matches/new`}
            className="btn-secondary"
          >
            <Plus className="size-4" />
            Add round
          </Link>
        </div>

        {matches.length === 0 ? (
          <div className="panel flex flex-col items-center px-6 py-10 text-center">
            <div className="mb-3 flex size-12 items-center justify-center rounded-2xl border border-dashed border-white/15 bg-white/[0.03] text-mist-500">
              <Dices className="size-5" />
            </div>
            <h3 className="text-lg font-semibold tracking-tight text-mist-100">No rounds yet</h3>
            <p className="mt-1 max-w-sm text-sm text-mist-400">
              Log the first match: opponent’s leader, dice, turn order, and the
              game score.
            </p>
            <Link
              to={`/tournaments/${tournament.id}/matches/new`}
              className="btn-primary mt-5"
            >
              <Plus className="size-4" />
              Add first match
            </Link>
          </div>
        ) : (
          <div className="space-y-2">
            {matches.map((match) => {
              const isBye = Boolean(match.isBye);
              const opponent = match.opponentLeaderId
                ? leaderMap.get(match.opponentLeaderId)
                : undefined;
              const result = getMatchResult(match);
              const isWin = result === 'win';
              const wonDice = match.diceWinner === 'me';
              const wentFirst = match.firstPlayer === 'me';

              // Alphas are luminance-balanced against the cool dark-blue base so
              // win, loss, and bye washes carry equal visual intensity.
              const rowSurface = isBye
                ? 'border-gold-400/22 bg-gradient-to-r from-gold-500/[0.13] via-gold-500/[0.035] to-ink-900/80 hover:border-gold-400/38'
                : isWin
                  ? 'border-emerald-400/22 bg-gradient-to-r from-emerald-500/[0.13] via-emerald-500/[0.035] to-ink-900/80 hover:border-emerald-400/38'
                  : 'border-crimson-400/26 bg-gradient-to-r from-crimson-500/[0.18] via-crimson-500/[0.05] to-ink-900/80 hover:border-crimson-400/42';

              const edgeBar = isBye
                ? 'bg-gold-400/80'
                : isWin
                  ? 'bg-emerald-400/85'
                  : 'bg-crimson-400/85';

              const scoreColor = isBye
                ? 'text-gold-200'
                : isWin
                  ? 'text-emerald-200'
                  : 'text-crimson-200';

              return (
                <div
                  key={match.id}
                  data-result={isBye ? 'bye' : result}
                  className={`group relative flex items-center gap-2 overflow-hidden rounded-2xl border py-2.5 pl-3 pr-2 shadow-[0_14px_40px_-26px_rgba(0,0,0,0.9)] backdrop-blur-sm transition sm:gap-3 sm:py-3 sm:pl-4 sm:pr-3 ${rowSurface}`}
                >
                  <span
                    className={`pointer-events-none absolute inset-y-0 left-0 w-[3px] ${edgeBar}`}
                    aria-hidden="true"
                  />

                  <span
                    className="w-5 shrink-0 text-center text-xs font-semibold tabular-nums text-mist-500"
                    aria-label={`Round ${match.round}`}
                  >
                    {match.round}
                  </span>

                  <Link
                    to={`/tournaments/${tournament.id}/matches/${match.id}/edit`}
                    className="flex min-w-0 flex-1 items-center gap-3"
                  >
                    {isBye ? (
                      <div className="flex aspect-[63/88] w-11 shrink-0 items-center justify-center rounded-[4.8%/3.4%] border border-dashed border-gold-400/35 bg-gold-400/[0.07] text-gold-300/85">
                        <Flag className="size-4" />
                      </div>
                    ) : (
                      <LeaderImage
                        leader={opponent}
                        className="w-11 shrink-0 shadow-md shadow-black/45"
                        alt=""
                      />
                    )}

                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm font-semibold text-mist-100">
                        {isBye ? 'Bye' : opponent?.name ?? 'Unknown leader'}
                      </div>
                      <span className="sr-only">
                        {isBye ? 'Bye win' : isWin ? 'Win' : 'Loss'}
                      </span>
                      {isBye ? (
                        <p className="mt-0.5 truncate text-[11px] text-mist-400">
                          No opponent this round
                        </p>
                      ) : match.opponentName ? (
                        <p className="mt-0.5 truncate text-xs text-mist-400">
                          vs {match.opponentName}
                        </p>
                      ) : null}

                      {match.notes ? (
                        <p className="mt-1 line-clamp-2 text-[11px] leading-relaxed text-mist-500">
                          {match.notes}
                        </p>
                      ) : null}
                    </div>

                    <div className="flex shrink-0 items-center gap-2 sm:gap-4">
                      {!isBye ? (
                        <>
                          <span
                            title={wonDice ? 'Won the dice' : 'Lost the dice'}
                            aria-label={wonDice ? 'Won the dice' : 'Lost the dice'}
                            data-dice={wonDice ? 'won' : 'lost'}
                            className={`flex w-6 items-center justify-center transition ${
                              wonDice
                                ? 'text-gold-300 drop-shadow-[0_0_8px_rgba(231,183,95,0.45)]'
                                : 'text-mist-600/35'
                            }`}
                          >
                            <Dices className="size-4" />
                          </span>

                          <span
                            title={wentFirst ? 'Went first' : 'Went second'}
                            aria-label={wentFirst ? 'Went first' : 'Went second'}
                            data-turn={wentFirst ? 'first' : 'second'}
                            className="w-7 text-center text-xs font-medium tabular-nums text-mist-300"
                          >
                            {wentFirst ? '1st' : '2nd'}
                          </span>
                        </>
                      ) : null}

                      <span
                        className={`w-10 text-right text-base font-bold leading-none tracking-tight tabular-nums sm:text-lg ${scoreColor}`}
                      >
                        {isBye
                          ? 'BYE'
                          : `${match.myGameWins}–${match.opponentGameWins}`}
                      </span>
                    </div>
                  </Link>

                  <button
                    type="button"
                    onClick={() => setMatchToDelete(match)}
                    className="icon-btn size-8 text-mist-600/75 hover:text-crimson-300"
                    aria-label={`Delete round ${match.round}`}
                  >
                    <Trash2 className="size-3.5" />
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </section>

      <ConfirmDialog
        open={Boolean(matchToDelete)}
        title="Delete this round?"
        description={
          matchToDelete
            ? matchToDelete.isBye
              ? `Round ${matchToDelete.round} bye will be removed from the ledger.`
              : `Round ${matchToDelete.round} against ${
                  matchToDelete.opponentLeaderId
                    ? leaderMap.get(matchToDelete.opponentLeaderId)?.name ??
                      'that leader'
                    : 'that leader'
                } will be removed from the ledger.`
            : ''
        }
        confirmLabel="Delete round"
        onClose={() => setMatchToDelete(null)}
        onConfirm={() => {
          if (!matchToDelete) return;
          deleteMatch(matchToDelete.id);
          toast('Round deleted.');
          setMatchToDelete(null);
        }}
      />

      <ConfirmDialog
        open={deleteEventOpen}
        title="Delete this event?"
        description={`“${tournament.name}” and its ${matches.length} logged round${
          matches.length === 1 ? '' : 's'
        } will be deleted. Export a backup first if you might want them later.`}
        confirmLabel="Delete event"
        onClose={() => setDeleteEventOpen(false)}
        onConfirm={() => {
          deleteTournament(tournament.id);
          toast('Event deleted.');
          navigate('/');
        }}
      />

      <Modal
        open={exportOpen}
        onClose={() => setExportOpen(false)}
        title="Export results image"
        description="A compact PNG card ready to share in Discord or social posts."
        size="lg"
        footer={
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            {canCopyImage ? (
              <button
                type="button"
                className="btn-secondary"
                onClick={handleCopyImage}
                disabled={!exportBlob || exporting}
              >
                {copied ? (
                  <Check className="size-4 text-emerald-300" />
                ) : (
                  <Copy className="size-4" />
                )}
                {copied ? 'Copied' : 'Copy image'}
              </button>
            ) : null}
            <button
              type="button"
              className="btn-primary"
              onClick={handleDownloadImage}
              disabled={!exportBlob || exporting}
            >
              <Download className="size-4" />
              Download PNG
            </button>
          </div>
        }
      >
        {exporting ? (
          <div className="flex flex-col items-center justify-center gap-3 rounded-2xl border border-white/[0.07] bg-ink-950/70 py-16 text-sm text-mist-400">
            <Loader2 className="size-6 animate-spin text-gold-300" />
            Rendering compact card…
          </div>
        ) : exportError ? (
          <div className="rounded-xl border border-crimson-400/30 bg-crimson-500/10 p-4 text-sm text-crimson-200">
            {exportError}
          </div>
        ) : exportUrl ? (
          <div className="overflow-hidden rounded-xl border border-white/10 bg-ink-950 shadow-2xl shadow-black/60">
            <img
              src={exportUrl}
              alt={`${tournament.name} tournament summary card`}
              className="block h-auto w-full"
            />
          </div>
        ) : null}
      </Modal>
    </div>
  );
}
