import { OPEN_PC, voicing, type Chord } from "./wheel-theory";

/** Guitar chord diagram with movable-shape support (fret number + barre) and the root in amber. */
export default function WheelChordDiagram({ chord, width = 72 }: { chord: Chord; width?: number }) {
  const v = voicing(chord.pc, chord.quality);
  const fretted = v.frets.filter(f => f > 0);
  const max = fretted.length ? Math.max(...fretted) : 0;
  const min = fretted.length ? Math.min(...fretted) : 1;
  const base = max <= 5 ? 1 : min;
  const sx = (i: number) => 20 + i * 12;
  const fy = (r: number) => 30 + r * 17;
  return (
    <svg viewBox="0 0 100 122" width={width} aria-hidden="true">
      {Array.from({ length: 6 }, (_, i) => (
        <line key={`s${i}`} x1={sx(i)} y1={30} x2={sx(i)} y2={115} strokeWidth={1} className="stroke-gray-400 dark:stroke-gray-500" />
      ))}
      {Array.from({ length: 6 }, (_, r) => (
        <line
          key={`f${r}`} x1={sx(0)} y1={fy(r)} x2={sx(5)} y2={fy(r)}
          strokeWidth={r === 0 && base === 1 ? 3.5 : 1}
          className={r === 0 && base === 1 ? "stroke-gray-800 dark:stroke-gray-200" : "stroke-gray-300 dark:stroke-gray-600"}
        />
      ))}
      {base > 1 && (
        <text x={16} y={fy(0) + 12} textAnchor="end" fontSize={10} className="fill-gray-500 dark:fill-gray-400">{base}fr</text>
      )}
      {v.frets.map((f, i) =>
        f < 0 ? (
          <text key={`m${i}`} x={sx(i)} y={25} textAnchor="middle" fontSize={12} className="fill-gray-500 dark:fill-gray-400">×</text>
        ) : f === 0 ? (
          <circle key={`m${i}`} cx={sx(i)} cy={21} r={3.2} fill="none" strokeWidth={1.3} className="stroke-gray-500 dark:stroke-gray-400" />
        ) : null,
      )}
      {v.barre && (
        <rect
          x={sx(v.barre.from) - 5.5} y={fy(v.barre.fret - base + 0.5) - 5}
          width={sx(v.barre.to) - sx(v.barre.from) + 11} height={10} rx={5}
          className="fill-gray-800 dark:fill-gray-100"
        />
      )}
      {v.frets.map((f, i) =>
        f > 0 ? (
          <circle
            key={`d${i}`} cx={sx(i)} cy={fy(f - base + 0.5)} r={5.3}
            className={(OPEN_PC[i] + f) % 12 === chord.pc ? "fill-indigo-500" : "fill-gray-800 dark:fill-gray-100"}
          />
        ) : null,
      )}
    </svg>
  );
}
