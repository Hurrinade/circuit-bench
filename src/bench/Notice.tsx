import { useState } from 'react'
import { twMerge } from 'tailwind-merge'

// Feedback on what the user just did. `id` changes on every notice so the fade restarts.
export type Notice = { message: string; tone: 'warning' | 'success'; id: number }

const noticeColor = { warning: 'text-warning', success: 'text-success' } as const

/** Holds the latest notice for a NoticeLine. */
export function useNotice() {
  const [notice, setNotice] = useState<Notice | null>(null)

  function notify(message: string, tone: Notice['tone'] = 'warning') {
    setNotice((previous) => ({ message, tone, id: (previous?.id ?? 0) + 1 }))
  }

  return { notice, notify, clearNotice: () => setNotice(null) }
}

/** One centered status line that fades out on its own. Position it with `className`. */
export function NoticeLine({ notice, className }: { notice: Notice | null; className?: string }) {
  return (
    <p role="status" className={twMerge('pointer-events-none text-center text-sm', className)}>
      {notice && <span key={notice.id} className={`animate-notice ${noticeColor[notice.tone]}`}>{notice.message}</span>}
    </p>
  )
}
