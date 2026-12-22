import { Button } from '@mantine/core'
import { CLIENT, dur, money, PLANNED } from './model'
import { Sync, type ReviewState } from './Review'
import { Sky } from './Sky'

/** The end of Check yesterday, on both screens: the total, whether it is synced, and one way out. */
export function Checked({ r, online, linked, notice, onDone }: { r: ReviewState; online: boolean; linked: boolean; notice?: React.ReactNode; onDone: () => void }) {
  return (
    <div className="checked">
      <div className="scene">
      {notice}
      <Sky turn="from-yesterday" done />
      <div className="say">
      <h2 tabIndex={-1} data-question>Yesterday is checked</h2>
      <div className="big">{dur(r.saved)}<span>Recorded yesterday, {dur(PLANNED)} planned</span><span>{money(r.saved)} for {CLIENT}</span></div>
      <Sync on={online} here={linked} />
      <Button size="md" onClick={onDone}>Done</Button>
      </div></div>
    </div>
  )
}
