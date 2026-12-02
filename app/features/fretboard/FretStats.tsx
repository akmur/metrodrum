import { useState } from "react";
import type { Instrument } from "@/providers/InstrumentProvider";
import {
  NOTES,
  STRINGS_BY_INSTRUMENT,
  avgMs,
  cellKey,
  firstTryRate,
  type CellStats,
  type StatsStore,
} from "./fret-stats";

const MIN_TRIES = 3; // below this a rate is too noisy to rank

const fmtSec = (ms: number | null) => (ms === null ? "–" : `${(ms / 1000).toFixed(1)}s`);
const pct = (r: number | null) => (r === null ? "–" : `${Math.round(r * 100)}%`);

function merge(cells: (CellStats | undefined)[]): CellStats {
  return cells.reduce<CellStats>(
    (a, c) =>
      c
        ? { shown: a.shown + c.shown, firstTry: a.firstTry + c.firstTry, ms: a.ms + c.ms, timed: a.timed + c.timed }
        : a,
    { shown: 0, firstTry: 0, ms: 0, timed: 0 },
  );
}

const CORAL: [number, number, number] = [255, 107, 94];
const AMBER: [number, number, number] = [255, 181, 71];
const TEAL: [number, number, number] = [74, 219, 200];
const mix = (a: [number, number, number], b: [number, number, number], t: number) =>
  `rgb(${a.map((v, i) => Math.round(v + (b[i] - v) * t)).join(",")})`;
/** 0 = always missed (coral) → 1 = always right first time (teal). */
const rateColor = (r: number) => (r < 0.5 ? mix(CORAL, AMBER, r / 0.5) : mix(AMBER, TEAL, (r - 0.5) / 0.5));

function Tile({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="flex flex-1 flex-col items-center rounded-xl bg-white px-3 py-3 dark:bg-gray-950/60 border border-gray-200 dark:border-[#23262f]">
      <span className="font-display text-2xl font-bold leading-tight text-gray-900 dark:text-white">{value}</span>
      <span className="text-[10px] font-semibold uppercase tracking-[0.12em] text-gray-400">{label}</span>
    </div>
  );
}

function RankRow({ label, cell }: { label: string; cell: CellStats }) {
  const r = firstTryRate(cell);
  return (
    <div className="flex items-center gap-3 text-sm">
      <span className="w-8 font-display font-bold text-gray-900 dark:text-white">{label}</span>
      <div className="h-2 flex-1 overflow-hidden rounded-full bg-gray-200 dark:bg-gray-800">
        <div className="h-full rounded-full" style={{ width: `${(r ?? 0) * 100}%`, background: rateColor(r ?? 0) }} />
      </div>
      <span className="w-10 text-right tabular-nums text-gray-600 dark:text-gray-300">{pct(r)}</span>
      <span className="w-12 text-right tabular-nums text-gray-400">{fmtSec(avgMs(cell))}</span>
    </div>
  );
}

export default function FretStats({
  stats,
  instrument,
  onReset,
}: {
  stats: StatsStore;
  instrument: Instrument;
  onReset: () => void;
}) {
  const [confirm, setConfirm] = useState(false);
  const strings = STRINGS_BY_INSTRUMENT[instrument];
  const cells = stats.cells[instrument];
  const total = merge(Object.values(cells));

  const perNote = NOTES.map(n => ({
    label: n,
    cell: merge(strings.map(s => cells[cellKey(s, n)])),
  })).filter(x => x.cell.shown >= MIN_TRIES);
  const perString = strings
    .map(s => ({ label: s, cell: merge(NOTES.map(n => cells[cellKey(s, n)])) }))
    .filter(x => x.cell.shown >= MIN_TRIES);

  const byRate = (xs: { label: string; cell: CellStats }[]) =>
    [...xs].sort((a, b) => (firstTryRate(b.cell)! - firstTryRate(a.cell)!) || ((avgMs(a.cell) ?? 1e9) - (avgMs(b.cell) ?? 1e9)));
  const ranked = byRate(perNote);
  const best = ranked.slice(0, 3);
  const worst = ranked.length > 3 ? ranked.slice(-3).reverse() : [];
  const stringRank = byRate(perString);

  const handleReset = () => {
    if (!confirm) { setConfirm(true); return; }
    setConfirm(false);
    onReset();
  };

  return (
    <div className="flex flex-col gap-6 rounded-3xl bg-gray-50 p-6 shadow-md dark:border dark:border-[#23262f] dark:bg-gray-900 sm:p-8">
      <div className="flex items-end justify-between gap-4">
        <div>
          <h3 className="text-2xl font-bold text-gray-900 dark:text-white">Your stats</h3>
          <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
            Saved on this device, separately for guitar and bass. “Right” means the first note you played was correct.
          </p>
        </div>
        {total.shown > 0 && (
          <button
            onClick={handleReset}
            onBlur={() => setConfirm(false)}
            className="text-xs font-semibold text-gray-500 hover:text-red-500 dark:text-gray-400"
          >
            {confirm ? "Click again to confirm" : "Reset stats"}
          </button>
        )}
      </div>

      {total.shown === 0 ? (
        <p className="rounded-2xl border border-dashed border-gray-300 px-4 py-8 text-center text-sm text-gray-500 dark:border-[#2a2e3a] dark:text-gray-400">
          Nothing yet. Activate the monitor and play a few prompts: your accuracy and response times will show up here.
        </p>
      ) : (
        <>
          <div className="flex gap-3">
            <Tile label="Prompts" value={total.shown} />
            <Tile label="Right first try" value={pct(firstTryRate(total))} />
            <Tile label="Avg response" value={fmtSec(avgMs(total))} />
          </div>

          {/* Heatmap */}
          <div className="flex flex-col gap-3">
            <span className="text-xs font-semibold uppercase tracking-[0.12em] text-gray-400">Heatmap · string × note</span>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[34rem] border-separate border-spacing-1 text-xs">
                <thead>
                  <tr>
                    <th className="w-6" />
                    {NOTES.map(n => (
                      <th key={n} className="font-semibold text-gray-500 dark:text-gray-400">{n}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {[...strings].reverse().map(s => (
                    <tr key={s}>
                      <th className="pr-1 text-right font-semibold text-gray-500 dark:text-gray-400">{s}</th>
                      {NOTES.map(n => {
                        const c = cells[cellKey(s, n)];
                        const r = firstTryRate(c);
                        return (
                          <td
                            key={n}
                            title={
                              c && c.shown > 0
                                ? `${s} string, ${n}: ${c.firstTry}/${c.shown} right first try, avg ${fmtSec(avgMs(c))}`
                                : `${s} string, ${n}: not asked yet`
                            }
                            className={`h-9 rounded-md text-center text-[10px] font-semibold tabular-nums text-[#1a1204] ${
                              r === null ? "bg-gray-200 dark:bg-gray-800" : ""
                            }`}
                            style={r === null ? undefined : { background: rateColor(r) }}
                          >
                            {r === null ? "" : fmtSec(avgMs(c))}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="flex items-center justify-between gap-4 text-[11px] text-gray-400">
              <span>Cell colour = how often you get it right first. Number = average response time.</span>
              <span className="flex shrink-0 items-center gap-1.5">
                missed
                <i className="block h-2 w-24 rounded-full" style={{ background: `linear-gradient(90deg, ${rateColor(0)}, ${rateColor(0.5)}, ${rateColor(1)})` }} />
                right
              </span>
            </div>
          </div>

          {/* Rankings */}
          <div className="grid gap-6 sm:grid-cols-2">
            <div className="flex flex-col gap-3">
              <span className="text-xs font-semibold uppercase tracking-[0.12em] text-gray-400">Notes you know best</span>
              {best.length ? best.map(x => <RankRow key={x.label} {...x} />) : (
                <span className="text-sm text-gray-400">Needs {MIN_TRIES}+ tries per note.</span>
              )}
            </div>
            <div className="flex flex-col gap-3">
              <span className="text-xs font-semibold uppercase tracking-[0.12em] text-gray-400">Notes to work on</span>
              {worst.length ? worst.map(x => <RankRow key={x.label} {...x} />) : (
                <span className="text-sm text-gray-400">Shows up once you have more data.</span>
              )}
            </div>
          </div>

          <div className="flex flex-col gap-3">
            <span className="text-xs font-semibold uppercase tracking-[0.12em] text-gray-400">By string</span>
            {stringRank.length ? stringRank.map(x => <RankRow key={x.label} label={x.label} cell={x.cell} />) : (
              <span className="text-sm text-gray-400">Needs {MIN_TRIES}+ tries per string.</span>
            )}
          </div>
        </>
      )}
    </div>
  );
}
