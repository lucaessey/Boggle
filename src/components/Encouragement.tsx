import balance from '../balance.json'
import './Encouragement.css'

export interface EncouragementMessage {
  id: number
  text: string
}

/** A separate live region keeps word encouragement independent of achievement toasts. */
export function Encouragement({ message }: { message: EncouragementMessage | null }) {
  return (
    <div className="encouragement-host" role="status" aria-live="polite" aria-atomic="true">
      {message && (
        <div
          key={message.id}
          className="encouragement"
          style={{ animationDuration: `${balance.encouragement.durationMs}ms` }}
        >
          {message.text}
        </div>
      )}
    </div>
  )
}
