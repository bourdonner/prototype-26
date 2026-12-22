import { IconCheck } from '@tabler/icons-react'

/** Where each turn ends, in degrees. A full turn is 24 hours, and 0 is this morning. The start is in app.css. */
const TURNS = { yesterday: -360, 'from-yesterday': 0, tonight: 180, 'from-tonight': 0 } as const
const STARS = [[6, 30, 2], [14, 12, 3], [25, 38, 2], [34, 16, 2], [46, 30, 3], [55, 10, 2], [66, 36, 2], [75, 18, 3], [86, 40, 2], [94, 14, 2]]
/** The land repeats every 480 units, so a full day of travel ends where it began. */
const LAPS = [-960, -480, 0, 480]
const FAR = LAPS.map((x) => `M${x} 34c40 0 90 -24 140 -10s90 16 130 6s80 -16 120 -4s60 8 90 8V80H${x}Z`).join('')
const NEAR = LAPS.map((x) => `M${x} 50c50 0 80 -14 130 -8s100 14 150 4s80 -10 110 -2s60 6 90 6V80H${x}Z`).join('')
const PINES = LAPS.flatMap((x) => [[62, 46, 1], [78, 46, .7], [214, 48, .9], [352, 43, 1.1], [370, 44, .75]].map(([dx, y, s]) => [x + dx, y, s]))
const CLOUD = 'a9 9 0 0 1 9-9 13 13 0 0 1 24-3 10 10 0 0 1 13 12Z'

/** The sun and the moon cross the whole scene while the land runs by: back in time for yesterday, ahead for today, then to now again, with a check.
 *  One number, --sky, moves everything and also sets how dark it is, so the light always matches the height of the sun. */
export function Sky({ turn, done }: { turn: keyof typeof TURNS; done?: boolean }) {
  return (
    <div className="sky-row" aria-hidden="true">
      <div className="sky" style={{ '--sky': TURNS[turn], animation: `${turn} 4.4s cubic-bezier(.3, .15, .45, 1) both` } as React.CSSProperties}>
        <div className="dusk" />
        <div className="night">{STARS.map(([x, y, s]) => <i key={x} style={{ left: `${x}%`, top: `${y}%`, width: s, height: s, animationDelay: `${x * -37}ms` }} />)}</div>
        <svg className="sun" viewBox="0 0 48 48"><circle className="glow" cx="24" cy="24" r="23" /><circle cx="24" cy="24" r="15" /></svg>
        <svg className="moon" viewBox="0 0 24 24"><path d="M20 14.5A8.6 8.6 0 0 1 9.5 4 8.6 8.6 0 1 0 20 14.5Z" /></svg>
        <svg className="land" viewBox="0 0 480 190" preserveAspectRatio="xMidYMax slice">
          <g className="clouds">{LAPS.map((x) => <path key={x} d={`M${x + 70} 46${CLOUD}M${x + 236} 74${CLOUD}M${x + 388} 38${CLOUD}`} />)}</g>
          <g transform="translate(0 110)"><path className="far" d={FAR} /><g className="near"><path d={PINES.map(([x, y, s]) => `M${x} ${y - 20 * s}l${7 * s} ${20 * s}h${-14 * s}Z`).join('')} className="pines" /><path d={NEAR} /></g></g>
        </svg>
      </div>
      {done && <i className="sky-check t-success-check" data-state="in"><IconCheck size={22} stroke={3} /></i>}
    </div>
  )
}
