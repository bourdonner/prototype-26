/** Signal, Wi-Fi and battery, drawn like the ones of iOS. */
export const Signals = ({ online }: { online: boolean }) => (
  <span className="ios-signals" role="img" aria-label={online ? 'Signal' : 'No signal'}>
    <svg width="19" height="12" viewBox="0 0 19 12">{[4, 6, 9, 12].map((h, i) => <rect key={h} x={i * 5} y={12 - h} width="3.4" height={h} rx="1" opacity={online ? 1 : .3} />)}</svg>
    {online && <svg width="17" height="12" viewBox="0 0 17 12" fill="none" stroke="currentColor" strokeWidth="2.1"><path d="M1 4.3a10.7 10.7 0 0 1 15 0M3.7 7.1a6.8 6.8 0 0 1 9.6 0" /><path d="M8.5 12 6 9.4a3.5 3.5 0 0 1 5 0z" fill="currentColor" stroke="none" /></svg>}
    <svg width="27" height="13" viewBox="0 0 27 13"><rect x=".5" y=".5" width="23" height="12" rx="3.8" fill="none" stroke="currentColor" opacity=".4" /><path d="M25 4.4v4.2c.8-.3 1.4-1.1 1.4-2.1s-.6-1.8-1.4-2.1z" opacity=".5" /><rect x="2" y="2" width="16" height="9" rx="2.4" /></svg>
  </span>
)
/** The top of an iPhone: 59 points, with the Dynamic Island of 126 by 37 in the middle. */
export const StatusBar = ({ time, online }: { time: string; online: boolean }) => <div className="ph-status"><span>{time.replace(/^0/, '')}</span><i aria-hidden="true" /><Signals online={online} /></div>
