import { CheckMark } from './Check'

/** Where each turn ends, in degrees. A full turn is 24 hours: 0 is the sun at the top, 180 the moon. The start is in app.css. */
const TURNS = { yesterday: -360, 'from-yesterday': 0, sunrise: 0 } as const

/** Only the sun and the moon, on white. A full turn back in time opens yesterday, and night becomes day when it is checked. Today only has the sun, coming up.
 *  One number, --sky, moves both, and one of them always rests in the centre, above the words. When something is done, the sun becomes the check mark. */
export function Sky({ turn, done }: { turn: keyof typeof TURNS; done?: boolean }) {
  return (
    <div className="sky-row" aria-hidden="true">
      <div className={done ? 'sky done' : 'sky'} style={{ '--sky': TURNS[turn], animation: `${turn} ${turn === 'sunrise' ? 2.08 : 3.52}s cubic-bezier(.3, .15, .45, 1) both` } as React.CSSProperties}>
        <svg className="sun" viewBox="0 0 48 48">{[0, 1, 2].map((i) => <circle key={i} className="wave" cx="24" cy="24" r="31.5" style={{ animationDelay: `${i * -1.4}s` }} />)}<circle cx="24" cy="24" r="15" /></svg>
        {turn !== 'sunrise' && <svg className="moon" viewBox="0 0 24 24"><path d="M20 14.5A8.6 8.6 0 0 1 9.5 4 8.6 8.6 0 1 0 20 14.5Z" /></svg>}
      </div>
      {done && <i className="sky-check"><CheckMark size={160} full /></i>}
    </div>
  )
}
