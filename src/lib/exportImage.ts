import type { Leader, Match, Tournament } from '../types';
import { formatEventDate } from './dates';
import { COLOR_HEX, leaderInitials } from './leaders';
import { formatOrdinal, getPlacingTone, type PlacingTone } from './placing';
import {
  formatPercent,
  formatRecord,
  getMatchResult,
  sortByRound,
  summarize,
} from './stats';

const CARD_WIDTH = 760;
const SCALE = 2;
const PAD = 24;
const CARD_RATIO = 63 / 88;
const FONT_SANS =
  '"Inter Variable", Inter, ui-sans-serif, system-ui, -apple-system, sans-serif';
const FONT_DISPLAY = '"Pirata One", Georgia, serif';

const PLACING_PALETTE: Record<
  PlacingTone,
  { accent: string; fill: string; border: string; ordinal: string; muted: string }
> = {
  gold: {
    accent: '#f4d58d',
    fill: 'rgba(231, 183, 95, 0.16)',
    border: 'rgba(231, 183, 95, 0.42)',
    ordinal: '#f8e4b8',
    muted: 'rgba(244, 213, 141, 0.72)',
  },
  silver: {
    accent: '#e3e9f2',
    fill: 'rgba(194, 204, 218, 0.14)',
    border: 'rgba(194, 204, 218, 0.36)',
    ordinal: '#e3e9f2',
    muted: 'rgba(194, 204, 218, 0.72)',
  },
  bronze: {
    accent: '#e4b184',
    fill: 'rgba(203, 138, 88, 0.16)',
    border: 'rgba(203, 138, 88, 0.4)',
    ordinal: '#f1cfad',
    muted: 'rgba(228, 177, 132, 0.75)',
  },
  neutral: {
    accent: '#7e8ba3',
    fill: 'rgba(255, 255, 255, 0.045)',
    border: 'rgba(255, 255, 255, 0.12)',
    ordinal: '#dbe2ee',
    muted: '#7e8ba3',
  },
};

export function exportFilename(tournament: Tournament): string {
  const slug = tournament.name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return `grand-line-ledger-${slug || 'tournament'}-${tournament.date}.png`;
}

function corsSafeImageUrl(url: string): string {
  if (!/^https?:\/\//i.test(url)) return url;
  // shortcut: Limitless CDN omits Access-Control-Allow-Origin, so route remote
  // art through wsrv.nl for CORS-clean canvas reads; bundle thumbnails locally
  // if offline card-art PNG export is ever required.
  const stripped = url.replace(/^https?:\/\//i, '');
  return `https://wsrv.nl/?url=${encodeURIComponent(stripped)}&w=320&output=webp`;
}

async function loadImage(url: string): Promise<HTMLImageElement | null> {
  if (!url) return null;
  const resolved = corsSafeImageUrl(url);
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    const timeout = window.setTimeout(() => resolve(null), 4500);
    img.onload = () => {
      window.clearTimeout(timeout);
      resolve(img);
    };
    img.onerror = () => {
      window.clearTimeout(timeout);
      resolve(null);
    };
    img.src = resolved;
  });
}

function roundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, radius);
}

function truncateText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let trimmed = text;
  while (trimmed.length > 1 && ctx.measureText(`${trimmed}…`).width > maxWidth) {
    trimmed = trimmed.slice(0, -1);
  }
  return `${trimmed}…`;
}

export function wrapLines(
  measure: (text: string) => number,
  text: string,
  maxWidth: number,
  maxLines: number,
): string[] {
  const paragraphs = text
    .trim()
    .split(/\r?\n+/)
    .map((p) => p.trim())
    .filter(Boolean);
  if (paragraphs.length === 0 || maxLines <= 0) return [];

  const lines: string[] = [];
  let overflowed = false;

  for (let pIdx = 0; pIdx < paragraphs.length; pIdx += 1) {
    const words = paragraphs[pIdx].split(/\s+/);
    let current = '';

    for (let wIdx = 0; wIdx < words.length; wIdx += 1) {
      const word = words[wIdx];
      const candidate = current ? `${current} ${word}` : word;
      if (measure(candidate) <= maxWidth || !current) {
        current = candidate;
      } else {
        lines.push(current);
        current = word;
        if (lines.length === maxLines) {
          overflowed = true;
          break;
        }
      }
    }

    if (overflowed) break;
    if (current) {
      lines.push(current);
      if (lines.length === maxLines) {
        if (pIdx < paragraphs.length - 1) overflowed = true;
        break;
      }
    }
  }

  if (lines.length === 0) return [];
  const lastIdx = lines.length - 1;
  let last = lines[lastIdx];
  if (overflowed || measure(last) > maxWidth) {
    while (last.length > 1 && measure(`${last}…`) > maxWidth) {
      last = last.slice(0, -1);
    }
    lines[lastIdx] = `${last.replace(/\s+$/, '')}…`;
  }
  return lines;
}

function drawLeaderCard(
  ctx: CanvasRenderingContext2D,
  leader: Leader | undefined,
  img: HTMLImageElement | null,
  x: number,
  y: number,
  w: number,
  h: number,
) {
  const radius = Math.max(2.5, w * 0.048);
  ctx.save();
  roundRectPath(ctx, x, y, w, h, radius);
  ctx.clip();

  if (img) {
    const imgRatio = img.naturalWidth / Math.max(1, img.naturalHeight);
    const boxRatio = w / h;
    let sx = 0;
    let sy = 0;
    let sw = img.naturalWidth;
    let sh = img.naturalHeight;
    if (imgRatio > boxRatio) {
      sw = img.naturalHeight * boxRatio;
      sx = (img.naturalWidth - sw) / 2;
    } else {
      sh = img.naturalWidth / boxRatio;
      sy = (img.naturalHeight - sh) / 2;
    }
    ctx.drawImage(img, sx, sy, sw, sh, x, y, w, h);
  } else {
    const colors = leader?.colors?.length ? leader.colors : (['Black'] as const);
    const grad = ctx.createLinearGradient(x, y, x + w, y + h);
    if (colors.length === 1) {
      grad.addColorStop(0, COLOR_HEX[colors[0]]);
      grad.addColorStop(1, `${COLOR_HEX[colors[0]]}88`);
    } else {
      colors.forEach((color, idx) => {
        grad.addColorStop(idx / (colors.length - 1), COLOR_HEX[color]);
      });
    }
    ctx.fillStyle = grad;
    ctx.fillRect(x, y, w, h);

    ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
    ctx.font = `700 ${Math.round(w * 0.34)}px ${FONT_SANS}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(leader ? leaderInitials(leader.name) : '?', x + w / 2, y + h / 2);
  }
  ctx.restore();

  ctx.save();
  roundRectPath(ctx, x, y, w, h, radius);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.18)';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.restore();
}

function drawDiceGlyph(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  won: boolean,
) {
  const size = 13;
  const x = cx - size / 2;
  const y = cy - size / 2;
  ctx.save();
  roundRectPath(ctx, x, y, size, size, 3);
  ctx.strokeStyle = won ? '#f4d58d' : 'rgba(126, 139, 163, 0.35)';
  ctx.fillStyle = won ? 'rgba(231, 183, 95, 0.14)' : 'transparent';
  ctx.lineWidth = 1.3;
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = won ? '#f4d58d' : 'rgba(126, 139, 163, 0.38)';
  const pips: [number, number][] = [
    [-3.1, -3.1],
    [3.1, -3.1],
    [0, 0],
    [-3.1, 3.1],
    [3.1, 3.1],
  ];
  for (const [dx, dy] of pips) {
    ctx.beginPath();
    ctx.arc(cx + dx, cy + dy, 1.05, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawCompassMark(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
) {
  const cx = x + size / 2;
  const cy = y + size / 2;
  const r = size / 2;
  ctx.save();
  ctx.strokeStyle = 'rgba(231, 183, 95, 0.75)';
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.72, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = '#e7b75f';
  ctx.beginPath();
  ctx.moveTo(cx, cy - r * 0.92);
  ctx.lineTo(cx + r * 0.22, cy - r * 0.22);
  ctx.lineTo(cx + r * 0.92, cy);
  ctx.lineTo(cx + r * 0.22, cy + r * 0.22);
  ctx.lineTo(cx, cy + r * 0.92);
  ctx.lineTo(cx - r * 0.22, cy + r * 0.22);
  ctx.lineTo(cx - r * 0.92, cy);
  ctx.lineTo(cx - r * 0.22, cy - r * 0.22);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#d95d5d';
  ctx.beginPath();
  ctx.moveTo(cx, cy - r * 0.78);
  ctx.lineTo(cx + r * 0.16, cy - r * 0.12);
  ctx.lineTo(cx, cy);
  ctx.lineTo(cx - r * 0.16, cy - r * 0.12);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawLeaderAccentGradient(
  ctx: CanvasRenderingContext2D,
  leader: Leader | undefined,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
): CanvasGradient {
  const colors = leader?.colors?.length ? leader.colors : (['Black'] as const);
  const grad = ctx.createLinearGradient(x0, y0, x1, y1);
  if (colors.length === 1) {
    grad.addColorStop(0, COLOR_HEX[colors[0]]);
    grad.addColorStop(1, '#e7b75f');
  } else {
    colors.forEach((c, idx) => grad.addColorStop(idx / (colors.length - 1), COLOR_HEX[c]));
  }
  return grad;
}

export interface ExportTournamentImageOptions {
  tournament: Tournament;
  matches: Match[];
  leaderMap: Map<string, Leader>;
}

/**
 * Renders a compact, share-ready 2x PNG summary card of a tournament and its
 * rounds using Canvas 2D (zero DOM-capture dependencies).
 */
export async function renderTournamentImage({
  tournament,
  matches,
  leaderMap,
}: ExportTournamentImageOptions): Promise<Blob> {
  if (document.fonts?.ready) {
    await document.fonts.ready.catch(() => undefined);
  }

  const ordered = sortByRound(matches);
  const yourLeader = leaderMap.get(tournament.leaderId);
  const record = summarize(ordered);
  const diceWonRecord = summarize(ordered.filter((m) => m.diceWinner === 'me'));
  const firstRecord = summarize(ordered.filter((m) => m.firstPlayer === 'me'));
  const secondRecord = summarize(
    ordered.filter((m) => m.firstPlayer === 'opponent'),
  );

  // Load unique card images in parallel.
  const uniqueLeaders = new Map<string, Leader>();
  if (yourLeader) uniqueLeaders.set(yourLeader.id, yourLeader);
  for (const m of ordered) {
    if (m.opponentLeaderId) {
      const opp = leaderMap.get(m.opponentLeaderId);
      if (opp) uniqueLeaders.set(opp.id, opp);
    }
  }
  const imageEntries = await Promise.all(
    [...uniqueLeaders.entries()].map(async ([id, leader]) => [
      id,
      await loadImage(leader.imageUrl),
    ] as const),
  );
  const imageMap = new Map<string, HTMLImageElement | null>(imageEntries);

  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context unavailable.');

  // Layout geometry (measure wrapped notes first so canvas height fits tightly).
  const innerW = CARD_WIDTH - PAD * 2;
  const heroH = 152;
  const useTwoCols = ordered.length >= 4;
  const cols = useTwoCols ? 2 : 1;
  const colGap = 10;
  const rowGap = 8;
  const baseRoundH = 58;
  const tileW = useTwoCols ? (innerW - colGap) / 2 : innerW;

  const eventNotesText = tournament.notes?.trim() ?? '';
  ctx.font = `500 11px ${FONT_SANS}`;
  const eventNoteLines = eventNotesText
    ? wrapLines((s) => ctx.measureText(s).width, eventNotesText, innerW - 30, 3)
    : [];
  const eventNotesLineH = 15;
  const eventNotesH =
    eventNoteLines.length > 0
      ? 24 + eventNoteLines.length * eventNotesLineH + 10
      : 0;
  const eventNotesTop = PAD + heroH + 10;

  const roundNoteMaxW = tileW - 28 - 14;
  const roundNoteLineH = 14;
  ctx.font = `400 10.5px ${FONT_SANS}`;
  const roundNoteLinesList = ordered.map((match) => {
    const text = match.notes?.trim() ?? '';
    return text
      ? wrapLines((s) => ctx.measureText(s).width, text, roundNoteMaxW, 2)
      : [];
  });

  const roundRows = ordered.length > 0 ? Math.ceil(ordered.length / cols) : 0;
  const rowHeights: number[] = [];
  for (let row = 0; row < roundRows; row += 1) {
    let maxH = baseRoundH;
    for (let col = 0; col < cols; col += 1) {
      const idx = row * cols + col;
      if (idx >= ordered.length) continue;
      const lines = roundNoteLinesList[idx];
      if (lines.length > 0) {
        maxH = Math.max(maxH, baseRoundH + 6 + lines.length * roundNoteLineH + 8);
      }
    }
    rowHeights.push(maxH);
  }

  const rowTops: number[] = [];
  const afterHeroBottom =
    eventNotesH > 0 ? eventNotesTop + eventNotesH : PAD + heroH;
  const roundsTop = afterHeroBottom + (ordered.length > 0 ? 14 : 0);
  let cursorY = roundsTop;
  for (let row = 0; row < roundRows; row += 1) {
    rowTops.push(cursorY);
    cursorY += rowHeights[row] + (row < roundRows - 1 ? rowGap : 0);
  }
  const roundsBottom = ordered.length > 0 ? cursorY : afterHeroBottom;
  const footerH = 34;
  const totalH = roundsBottom + 16 + footerH;

  canvas.width = CARD_WIDTH * SCALE;
  canvas.height = totalH * SCALE;
  ctx.scale(SCALE, SCALE);

  // 1. Background & nautical atmosphere.
  const bg = ctx.createLinearGradient(0, 0, 0, totalH);
  bg.addColorStop(0, '#0a1220');
  bg.addColorStop(0.5, '#080e19');
  bg.addColorStop(1, '#050911');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, CARD_WIDTH, totalH);

  // Subtle leader ambient radial glow.
  const glowColor = yourLeader?.colors[0]
    ? COLOR_HEX[yourLeader.colors[0]]
    : '#e7b75f';
  const glow = ctx.createRadialGradient(
    CARD_WIDTH * 0.16,
    0,
    10,
    CARD_WIDTH * 0.16,
    0,
    340,
  );
  glow.addColorStop(0, `${glowColor}28`);
  glow.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, CARD_WIDTH, totalH);

  // Subtle chart grid.
  ctx.strokeStyle = 'rgba(231, 183, 95, 0.028)';
  ctx.lineWidth = 1;
  for (let gx = 48; gx < CARD_WIDTH; gx += 48) {
    ctx.beginPath();
    ctx.moveTo(gx, 0);
    ctx.lineTo(gx, totalH);
    ctx.stroke();
  }
  for (let gy = 48; gy < totalH; gy += 48) {
    ctx.beginPath();
    ctx.moveTo(0, gy);
    ctx.lineTo(CARD_WIDTH, gy);
    ctx.stroke();
  }

  // Top leader-color hairline.
  ctx.fillStyle = drawLeaderAccentGradient(ctx, yourLeader, 0, 0, CARD_WIDTH, 0);
  ctx.fillRect(0, 0, CARD_WIDTH, 3);

  // 2. Hero card container.
  const heroX = PAD;
  const heroY = PAD;
  roundRectPath(ctx, heroX, heroY, innerW, heroH, 16);
  ctx.fillStyle = 'rgba(13, 21, 36, 0.86)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.09)';
  ctx.lineWidth = 1;
  ctx.stroke();

  // Left hero: leader card + event & leader info.
  const heroCardW = 86;
  const heroCardH = heroCardW / CARD_RATIO; // ~120px
  const heroCardX = heroX + 16;
  const heroCardY = heroY + (heroH - heroCardH) / 2;
  drawLeaderCard(
    ctx,
    yourLeader,
    yourLeader ? (imageMap.get(yourLeader.id) ?? null) : null,
    heroCardX,
    heroCardY,
    heroCardW,
    heroCardH,
  );

  const dividerX = heroX + Math.round(innerW * 0.56);
  const infoX = heroCardX + heroCardW + 16;
  const infoMaxW = dividerX - infoX - 14;

  // Format eyebrow.
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = 'rgba(231, 183, 95, 0.88)';
  ctx.font = `600 10px ${FONT_SANS}`;
  ctx.fillText(
    truncateText(ctx, (tournament.format || 'TOURNAMENT').toUpperCase(), infoMaxW),
    infoX,
    heroY + 30,
  );

  // Event title.
  ctx.fillStyle = '#eef2f8';
  ctx.font = `700 20px ${FONT_SANS}`;
  ctx.fillText(truncateText(ctx, tournament.name, infoMaxW), infoX, heroY + 54);

  // Date & location.
  const metaParts = [formatEventDate(tournament.date)];
  if (tournament.location) metaParts.push(tournament.location);
  ctx.fillStyle = '#7e8ba3';
  ctx.font = `500 11px ${FONT_SANS}`;
  ctx.fillText(truncateText(ctx, metaParts.join(' · '), infoMaxW), infoX, heroY + 72);

  // Leader name + set ID.
  ctx.fillStyle = '#dbe2ee';
  ctx.font = `600 13px ${FONT_SANS}`;
  const leaderLine = yourLeader
    ? `${yourLeader.name}  ·  ${yourLeader.id}`
    : 'Unknown leader';
  ctx.fillText(truncateText(ctx, leaderLine, infoMaxW), infoX, heroY + 96);

  // Placing plaque (if set).
  if (tournament.placing !== undefined) {
    const tone = getPlacingTone(tournament.placing, tournament.playerCount);
    const pStyle = PLACING_PALETTE[tone];
    const ord = formatOrdinal(tournament.placing);
    const denom =
      tournament.playerCount !== undefined ? `/ ${tournament.playerCount}` : '';
    const pct =
      tournament.playerCount && tournament.playerCount > 0
        ? (tournament.placing / tournament.playerCount) * 100
        : null;
    const topTag =
      pct !== null && pct <= 25
        ? `TOP ${pct < 1 ? '<1%' : `${Math.round(pct)}%`}`
        : null;

    ctx.font = `700 13px ${FONT_SANS}`;
    const ordW = ctx.measureText(ord).width;
    ctx.font = `500 11px ${FONT_SANS}`;
    const denomW = denom ? ctx.measureText(denom).width + 4 : 0;
    ctx.font = `600 9.5px ${FONT_SANS}`;
    const topW = topTag ? ctx.measureText(topTag).width + 16 : 0;
    const plaqueW = Math.min(infoMaxW, 14 + ordW + denomW + topW + 12);
    const plaqueH = 26;
    const plaqueY = heroY + 110;

    ctx.save();
    roundRectPath(ctx, infoX, plaqueY, plaqueW, plaqueH, 8);
    ctx.fillStyle = pStyle.fill;
    ctx.fill();
    ctx.strokeStyle = pStyle.border;
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.clip();
    ctx.fillStyle = pStyle.accent;
    ctx.fillRect(infoX, plaqueY, 3, plaqueH);
    ctx.restore();

    let cursor = infoX + 11;
    ctx.fillStyle = pStyle.ordinal;
    ctx.font = `700 13px ${FONT_SANS}`;
    ctx.textBaseline = 'middle';
    ctx.fillText(ord, cursor, plaqueY + plaqueH / 2 + 0.5);
    cursor += ordW + 4;

    if (denom) {
      ctx.fillStyle = pStyle.muted;
      ctx.font = `500 11px ${FONT_SANS}`;
      ctx.fillText(denom, cursor, plaqueY + plaqueH / 2 + 0.5);
      cursor += denomW;
    }

    if (topTag && cursor + topW - 10 <= infoX + plaqueW) {
      ctx.fillStyle = 'rgba(255,255,255,0.14)';
      ctx.fillRect(cursor + 4, plaqueY + 7, 1, plaqueH - 14);
      ctx.fillStyle = pStyle.muted;
      ctx.font = `600 9.5px ${FONT_SANS}`;
      ctx.fillText(topTag, cursor + 12, plaqueY + plaqueH / 2 + 0.5);
    }
    ctx.textBaseline = 'alphabetic';
  }

  // Vertical divider inside hero.
  ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
  ctx.fillRect(dividerX, heroY + 16, 1, heroH - 32);

  // Right hero: record, win rate, bar, splits.
  const rightX = dividerX + 20;
  const rightW = heroX + innerW - rightX - 18;

  ctx.fillStyle = '#eef2f8';
  ctx.font = `700 28px ${FONT_SANS}`;
  const recStr = formatRecord(record);
  ctx.fillText(recStr, rightX, heroY + 42);
  const recW = ctx.measureText(recStr).width;

  ctx.fillStyle = '#98a5bb';
  ctx.font = `600 14px ${FONT_SANS}`;
  ctx.fillText(formatPercent(record.matchWinRate), rightX + recW + 10, heroY + 41);

  ctx.fillStyle = '#7e8ba3';
  ctx.font = `500 11px ${FONT_SANS}`;
  const subLine = `${record.matches} round${record.matches === 1 ? '' : 's'} · ${record.gamesWon}–${record.gamesLost} games${record.gameWinRate !== null ? ` (${formatPercent(record.gameWinRate)})` : ''}`;
  ctx.fillText(subLine, rightX, heroY + 60);

  // Win/loss bar.
  const barY = heroY + 72;
  const barH = 6;
  ctx.save();
  roundRectPath(ctx, rightX, barY, rightW, barH, 3);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.09)';
  ctx.fill();
  ctx.clip();
  if (record.matches > 0) {
    const winW = (record.wins / record.matches) * rightW;
    ctx.fillStyle = 'rgba(88, 185, 138, 0.92)';
    ctx.fillRect(rightX, barY, winW, barH);
    ctx.fillStyle = 'rgba(217, 93, 93, 0.88)';
    ctx.fillRect(rightX + winW, barY, rightW - winW, barH);
  }
  ctx.restore();

  // Horizontal divider above splits.
  ctx.fillStyle = 'rgba(255, 255, 255, 0.07)';
  ctx.fillRect(rightX, heroY + 92, rightW, 1);

  const splits = [
    { label: 'DICE WON', rec: diceWonRecord },
    { label: 'GOING 1ST', rec: firstRecord },
    { label: 'GOING 2ND', rec: secondRecord },
  ];
  const splitW = rightW / 3;
  splits.forEach((split, idx) => {
    const sx = rightX + idx * splitW;
    ctx.fillStyle = '#7e8ba3';
    ctx.font = `600 9.5px ${FONT_SANS}`;
    ctx.fillText(split.label, sx, heroY + 111);

    ctx.fillStyle = '#eef2f8';
    ctx.font = `700 15px ${FONT_SANS}`;
    const sRec = formatRecord(split.rec);
    ctx.fillText(sRec, sx, heroY + 131);
    const sRecW = ctx.measureText(sRec).width;

    ctx.fillStyle = '#7e8ba3';
    ctx.font = `500 10.5px ${FONT_SANS}`;
    ctx.fillText(formatPercent(split.rec.matchWinRate), sx + sRecW + 5, heroY + 131);
  });

  // 2b. Optional event notes strip.
  if (eventNoteLines.length > 0) {
    ctx.save();
    roundRectPath(ctx, PAD, eventNotesTop, innerW, eventNotesH, 12);
    ctx.fillStyle = 'rgba(13, 21, 36, 0.78)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.clip();
    ctx.fillStyle = 'rgba(231, 183, 95, 0.65)';
    ctx.fillRect(PAD, eventNotesTop, 3, eventNotesH);
    ctx.restore();

    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = 'rgba(231, 183, 95, 0.8)';
    ctx.font = `600 9px ${FONT_SANS}`;
    ctx.fillText('EVENT NOTES', PAD + 14, eventNotesTop + 17);

    ctx.fillStyle = '#b9c4d6';
    ctx.font = `500 11px ${FONT_SANS}`;
    eventNoteLines.forEach((line, i) => {
      ctx.fillText(line, PAD + 14, eventNotesTop + 34 + i * eventNotesLineH);
    });
  }

  // 3. Compact rounds grid.
  const thumbW = 33;
  const thumbH = thumbW / CARD_RATIO; // ~46px

  ordered.forEach((match, idx) => {
    const col = idx % cols;
    const row = Math.floor(idx / cols);
    const tx = PAD + col * (tileW + colGap);
    const ty = rowTops[row];
    const tileH = rowHeights[row];
    const noteLines = roundNoteLinesList[idx];
    const headerCenterY = ty + baseRoundH / 2;
    const isBye = Boolean(match.isBye);
    const result = getMatchResult(match);
    const isWin = result === 'win';
    const opponent = match.opponentLeaderId
      ? leaderMap.get(match.opponentLeaderId)
      : undefined;

    // Gradient tile surface — luminance-balanced against dark navy base.
    ctx.save();
    roundRectPath(ctx, tx, ty, tileW, tileH, 12);
    const grad = ctx.createLinearGradient(tx, ty, tx + tileW, ty);
    if (isBye) {
      grad.addColorStop(0, 'rgba(201, 154, 71, 0.14)');
      grad.addColorStop(0.5, 'rgba(201, 154, 71, 0.04)');
      grad.addColorStop(1, 'rgba(13, 21, 36, 0.84)');
    } else if (isWin) {
      grad.addColorStop(0, 'rgba(61, 150, 108, 0.14)');
      grad.addColorStop(0.5, 'rgba(61, 150, 108, 0.04)');
      grad.addColorStop(1, 'rgba(13, 21, 36, 0.84)');
    } else {
      grad.addColorStop(0, 'rgba(200, 69, 69, 0.19)');
      grad.addColorStop(0.5, 'rgba(200, 69, 69, 0.055)');
      grad.addColorStop(1, 'rgba(13, 21, 36, 0.84)');
    }
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.strokeStyle = isBye
      ? 'rgba(231, 183, 95, 0.24)'
      : isWin
        ? 'rgba(88, 185, 138, 0.23)'
        : 'rgba(217, 93, 93, 0.27)';
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.clip();
    ctx.fillStyle = isBye
      ? 'rgba(231, 183, 95, 0.85)'
      : isWin
        ? 'rgba(88, 185, 138, 0.85)'
        : 'rgba(217, 93, 93, 0.85)';
    ctx.fillRect(tx, ty, 3, tileH);
    ctx.restore();

    // Round numeral.
    ctx.fillStyle = '#7e8ba3';
    ctx.font = `600 11px ${FONT_SANS}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(match.round), tx + 16, headerCenterY);

    // Card thumbnail or Bye marker.
    const cardX = tx + 28;
    const cardY = ty + (baseRoundH - thumbH) / 2;
    if (isBye) {
      ctx.save();
      roundRectPath(ctx, cardX, cardY, thumbW, thumbH, 2.5);
      ctx.fillStyle = 'rgba(231, 183, 95, 0.08)';
      ctx.fill();
      ctx.setLineDash([3, 2]);
      ctx.strokeStyle = 'rgba(231, 183, 95, 0.4)';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = '#f4d58d';
      ctx.font = `700 9px ${FONT_SANS}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('BYE', cardX + thumbW / 2, cardY + thumbH / 2);
      ctx.restore();
    } else {
      drawLeaderCard(
        ctx,
        opponent,
        opponent ? (imageMap.get(opponent.id) ?? null) : null,
        cardX,
        cardY,
        thumbW,
        thumbH,
      );
    }

    // Right-aligned fixed metadata cluster.
    const scoreX = tx + tileW - 14;
    const turnCenterX = scoreX - 50;
    const diceCenterX = turnCenterX - 28;

    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = isBye ? '#f8e4b8' : isWin ? '#b0e6ca' : '#efb8b8';
    ctx.font = `700 14px ${FONT_SANS}`;
    ctx.fillText(
      isBye ? 'BYE' : `${match.myGameWins}–${match.opponentGameWins}`,
      scoreX,
      headerCenterY,
    );

    if (!isBye) {
      drawDiceGlyph(ctx, diceCenterX, headerCenterY, match.diceWinner === 'me');
      ctx.textAlign = 'center';
      ctx.fillStyle = '#b9c4d6';
      ctx.font = `500 11px ${FONT_SANS}`;
      ctx.fillText(
        match.firstPlayer === 'me' ? '1st' : '2nd',
        turnCenterX,
        headerCenterY,
      );
    }

    // Leader name & opponent subtext.
    const nameX = cardX + thumbW + 10;
    const rightBound = isBye ? scoreX - 42 : diceCenterX - 14;
    const nameMaxW = Math.max(40, rightBound - nameX);

    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    const subtext = isBye
      ? 'No opponent'
      : match.opponentName
        ? `vs ${match.opponentName}`
        : opponent?.setCode ?? '';

    ctx.fillStyle = '#eef2f8';
    ctx.font = `600 12.5px ${FONT_SANS}`;
    ctx.fillText(
      truncateText(ctx, isBye ? 'Bye' : opponent?.name ?? 'Unknown leader', nameMaxW),
      nameX,
      subtext ? headerCenterY - 8 : headerCenterY,
    );

    if (subtext) {
      ctx.fillStyle = '#7e8ba3';
      ctx.font = `500 10.5px ${FONT_SANS}`;
      ctx.fillText(truncateText(ctx, subtext, nameMaxW), nameX, headerCenterY + 9);
    }

    // Optional per-round notes below the top row.
    if (noteLines.length > 0) {
      const noteTop = ty + baseRoundH;
      ctx.fillStyle = 'rgba(255, 255, 255, 0.06)';
      ctx.fillRect(cardX, noteTop, tileW - 28 - 14, 1);

      ctx.textAlign = 'left';
      ctx.textBaseline = 'alphabetic';
      ctx.fillStyle = '#98a5bb';
      ctx.font = `400 10.5px ${FONT_SANS}`;
      noteLines.forEach((line, i) => {
        ctx.fillText(line, cardX, noteTop + 15 + i * roundNoteLineH);
      });
    }
  });

  // 4. Footer brand signature.
  const footerY = totalH - footerH;
  ctx.fillStyle = 'rgba(255, 255, 255, 0.06)';
  ctx.fillRect(PAD, footerY, innerW, 1);

  drawCompassMark(ctx, PAD, footerY + 9, 16);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#dbe2ee';
  ctx.font = `400 14px ${FONT_DISPLAY}`;
  ctx.fillText('Grand Line Ledger', PAD + 22, footerY + 18);

  ctx.textAlign = 'right';
  ctx.fillStyle = '#63708a';
  ctx.font = `600 9.5px ${FONT_SANS}`;
  ctx.fillText('ONE PIECE TCG · TOURNAMENT REPORT', CARD_WIDTH - PAD, footerY + 17);

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error('Could not encode PNG image.'));
    }, 'image/png');
  });
}
