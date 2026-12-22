import { IconCheck } from '@tabler/icons-react'

/** Degrees the sky turns, from and to. A full turn is 24 hours, and 0 is this morning. */
const TURNS = { yesterday: [0, -360], 'from-yesterday': [-360, 0], tonight: [0, 180], 'from-tonight': [180, 0] } as const
const STARS = [[12, 30, 2], [22, 14, 3], [36, 34, 2], [47, 12, 2], [60, 26, 3], [71, 10, 2], [82, 32, 2], [90, 16, 3]]

/** The sun and the moon cross the horizon: back in time for yesterday, ahead for today, then to now again, with a check.
 *  One number, --sky, turns them and also sets how dark it is, so the light always matches the height of the sun. */
export function Sky({ turn, done }: { turn: keyof typeof TURNS; done?: boolean }) {
  const [from, to] = TURNS[turn]
  return (
    <div className="sky-row" aria-hidden="true">
      <div className="sky" style={{ '--from': from, '--to': to } as React.CSSProperties}>
        <div className="dusk" />
        <div className="night">{STARS.map(([x, y, s]) => <i key={x} style={{ left: `${x}%`, top: `${y}%`, width: s, height: s, animationDelay: `${x * -37}ms` }} />)}</div>
        <div className="sky-turn">
          <svg className="sun" viewBox="0 0 48 48"><circle className="glow" cx="24" cy="24" r="23" /><circle cx="24" cy="24" r="14" /></svg>
          <svg className="moon" viewBox="0 0 24 24"><path d="M20 14.5A8.6 8.6 0 0 1 9.5 4 8.6 8.6 0 1 0 20 14.5Z" /></svg>
        </div>
        <svg className="clouds" viewBox="0 0 240 60"><path d="M22 30a9 9 0 0 1 9-9 13 13 0 0 1 24-3 10 10 0 0 1 13 12Z" /><path d="M168 46a7 7 0 0 1 7-7 10 10 0 0 1 19-2 8 8 0 0 1 10 9Z" /></svg>
        <svg className="hills" viewBox="0 0 240 40" preserveAspectRatio="none"><path className="far" d="M-120 18C-80 4 -40 30 0 22C40 14 84 4 128 18S208 24 240 8S320 24 360 12V40H-120Z" /><path className="near" d="M-120 26C-80 36 -44 40 0 30C44 20 96 34 142 28S212 16 240 24S320 34 360 22V40H-120Z" /></svg>
      </div>
      {done && <i className="sky-check t-success-check" data-state="in"><IconCheck size={20} stroke={3} /></i>}
    </div>
  )
}
