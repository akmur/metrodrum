interface Props {
  /** Strings listed low → high. Drawn with the highest string on top. */
  strings: readonly string[];
  selected: Record<string, boolean>;
  target: string | null;
  /** Frets to mark on the target string (0 = open string + 12th fret). */
  answerFret: number | null;
  tone: "correct" | "reveal" | null;
}

const VW = 900, LM = 48, RM = 12, TM = 16, BM = 30, SS = 36;
const FW = (VW - LM - RM) / 12;

export default function FretDiagram({ strings, selected, target, answerFret, tone }: Props) {
  const rows = [...strings].reverse();
  const BH = (rows.length - 1) * SS;
  const VH = TM + BH + BM;
  const color = tone === "correct" ? "#22c55e" : "#f59e0b";
  const targetRow = target ? rows.indexOf(target) : -1;
  const y = (i: number) => TM + i * SS;

  const answerXs =
    answerFret === null ? [] : answerFret === 0 ? [LM - 11, LM + 11.5 * FW] : [LM + (answerFret - 0.5) * FW];

  return (
    <svg viewBox={`0 0 ${VW} ${VH}`} className="w-full" aria-label="Fretboard">
      {rows.map((s, i) => {
        const isTarget = s === target;
        const dim = !selected[s];
        return (
          <g key={s} opacity={dim ? 0.3 : 1}>
            <text
              x={LM - 28} y={y(i) + 5} textAnchor="middle" fontSize={isTarget ? 17 : 14}
              fontWeight={isTarget ? 700 : 400}
              className={isTarget ? "fill-indigo-500" : "fill-gray-600 dark:fill-gray-400"}
            >
              {s}
            </text>
            <line
              x1={LM} y1={y(i)} x2={VW - RM} y2={y(i)}
              strokeWidth={isTarget ? 3 : 1.5}
              className={isTarget ? "stroke-indigo-500" : "stroke-gray-400 dark:stroke-gray-500"}
            />
          </g>
        );
      })}

      <line x1={LM} y1={TM} x2={LM} y2={TM + BH} strokeWidth={7} className="stroke-gray-900 dark:stroke-gray-200" />

      {Array.from({ length: 12 }, (_, i) => (
        <g key={i}>
          <line
            x1={LM + (i + 1) * FW} y1={TM} x2={LM + (i + 1) * FW} y2={TM + BH}
            strokeWidth={1.5} className="stroke-gray-800 dark:stroke-gray-500"
          />
          <text
            x={LM + (i + 0.5) * FW} y={VH - 8} textAnchor="middle" fontSize={12}
            className="fill-gray-500 dark:fill-gray-400"
          >
            {i + 1}
          </text>
        </g>
      ))}

      {[3, 5, 7, 9].map(f => (
        <circle key={f} cx={LM + (f - 0.5) * FW} cy={TM + BH / 2} r={5} className="fill-gray-300 dark:fill-gray-600" />
      ))}
      {[0.25, 0.75].map(p => (
        <circle key={p} cx={LM + 11.5 * FW} cy={TM + BH * p} r={5} className="fill-gray-300 dark:fill-gray-600" />
      ))}

      {targetRow >= 0 && answerXs.map((x, i) => (
        <circle
          key={i} cx={x} cy={y(targetRow)} r={13}
          fill={answerFret === 0 && i === 0 ? "none" : color}
          stroke={color} strokeWidth={3}
        />
      ))}
    </svg>
  );
}
