import { useI18n } from "@/i18n/I18nProvider";
import { NOTE_NAMES } from "./blues-data";
import { OPEN_PC, STRINGS_BY_INSTRUMENT } from "@/features/fretboard/fret-stats";
import type { Instrument } from "@/providers/InstrumentProvider";

interface Props {
  instrument: Instrument;
  /** Pitch class of the key's tonic (0 = C) */
  rootPc: number;
  intervals: readonly number[];
  /** Interval of the "blue note", drawn in amber */
  blueNote?: number;
  /** Pitch class of the chord being played; its notes get a ring */
  chordPc?: number | null;
}

const VW = 900, LM = 52, RM = 12, TM = 18, BM = 28, SS = 34;
const FW = (VW - LM - RM) / 12;

export default function ScaleFretboard({ instrument, rootPc, intervals, blueNote, chordPc }: Props) {
  const { t } = useI18n();
  const rows = [...STRINGS_BY_INSTRUMENT[instrument]].reverse(); // high string on top
  const BH = (rows.length - 1) * SS;
  const VH = TM + BH + BM;
  const y = (i: number) => TM + i * SS;

  const dots: { x: number; y: number; pc: number; interval: number }[] = [];
  rows.forEach((s, i) => {
    for (let fret = 0; fret <= 12; fret++) {
      const pc = (OPEN_PC[instrument][s] + fret) % 12;
      const interval = (pc - rootPc + 12) % 12;
      if (!intervals.includes(interval)) continue;
      dots.push({ x: fret === 0 ? LM - 12 : LM + (fret - 0.5) * FW, y: y(i), pc, interval });
    }
  });

  return (
    <svg viewBox={`0 0 ${VW} ${VH}`} className="w-full" aria-label={t.blues.scaleAria}>
      {rows.map((s, i) => (
        <g key={s}>
          <text x={LM - 34} y={y(i) + 5} textAnchor="middle" fontSize={13} className="fill-gray-600 dark:fill-gray-400">{t.note(s)}</text>
          <line x1={LM} y1={y(i)} x2={VW - RM} y2={y(i)} strokeWidth={1.5} className="stroke-gray-400 dark:stroke-gray-500" />
        </g>
      ))}
      <line x1={LM} y1={TM} x2={LM} y2={TM + BH} strokeWidth={7} className="stroke-gray-900 dark:stroke-gray-200" />
      {Array.from({ length: 12 }, (_, i) => (
        <g key={i}>
          <line x1={LM + (i + 1) * FW} y1={TM} x2={LM + (i + 1) * FW} y2={TM + BH} strokeWidth={1.5} className="stroke-gray-800 dark:stroke-gray-500" />
          <text x={LM + (i + 0.5) * FW} y={VH - 8} textAnchor="middle" fontSize={11} className="fill-gray-500 dark:fill-gray-400">{i + 1}</text>
        </g>
      ))}
      {dots.map((d, i) => {
        const isRoot = d.interval === 0;
        const isBlue = blueNote !== undefined && d.interval === blueNote;
        const isChord = chordPc !== null && chordPc !== undefined && d.pc === chordPc;
        const fill = isRoot ? "#6366f1" : isBlue ? "#f59e0b" : "#94a3b8";
        return (
          <g key={i}>
            {isChord && <circle cx={d.x} cy={d.y} r={15} fill="none" stroke="#22c55e" strokeWidth={3} />}
            <circle cx={d.x} cy={d.y} r={11} fill={fill} />
            <text x={d.x} y={d.y + 4} textAnchor="middle" fontSize={t.note(NOTE_NAMES[d.pc]).length > 3 ? 8.5 : 10} fontWeight={700} fill="white">
              {t.note(NOTE_NAMES[d.pc])}
            </text>
          </g>
        );
      })}
    </svg>
  );
}
