import { CloseButton } from '@mantine/core'
import { CLIENT, dur, money } from './model'
import { Sync, type ReviewState } from './Review'
import { Sky } from './Sky'

/** The end of Check yesterday, on both screens: the total, and the same way out as the other dialogs. It only speaks of the sync when something is not synced. */
export function Checked({ r, online, linked, notice, onDone }: { r: ReviewState; online: boolean; linked: boolean; notice?: React.ReactNode; onDone: () => void }) {
  return (
    <div className="checked">
      <div className="scene">
      <CloseButton className="leave" size="lg" aria-label="Close" onClick={onDone} />
      {notice}
      <Sky turn="from-yesterday" done />
      <div className="say">
      <h2 tabIndex={-1} data-question>Yesterday is checked</h2>
      <div className="big">{dur(r.saved)} recorded<span>{money(r.saved)} for {CLIENT}</span></div>
      {!online && <Sync on={online} here={linked} />}
      </div></div>
    </div>
  )
}
