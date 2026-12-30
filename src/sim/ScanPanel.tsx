import { useConvexAuth, useMutation, useQuery } from 'convex/react'
import { Check, FolderOpen, QrCode, X } from 'lucide-react'
import { QRCodeSVG } from 'qrcode.react'
import { useRef, useState } from 'react'
import { api } from '../../convex/_generated/api'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { cn } from '@/lib/utils'
import { thicknesses } from './model'
import { parseScan, type ScanDraft } from './scan'

function PhoneConnection() {
  const connected = useQuery(api.scans.connected)
  const connect = useMutation(api.scans.connect)
  const disconnect = useMutation(api.scans.disconnect)
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function changeConnection() {
    setBusy(true)
    setError('')
    try {
      if (connected) {
        setCode('')
        await disconnect({})
        return
      }
      const site = new URL(import.meta.env.VITE_CONVEX_SITE_URL)
      if (site.protocol !== 'https:') return setError('iPhone pairing requires an HTTPS Convex site.')
      // Only the QR carries the upload key. Convex stores its digest.
      const bytes = crypto.getRandomValues(new Uint8Array(32))
      const key = Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('')
      const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(key))
      const keyHash = Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, '0')).join('')
      await connect({ keyHash })
      const query = new URLSearchParams({ site: site.origin, key })
      setCode('circuitbench-scanner://connect?' + query)
    } catch {
      setError('Could not update the iPhone connection. Try again.')
    } finally {
      setBusy(false)
    }
  }

  return <>
    <Button variant="outline" className="gap-1 px-1 text-xs" disabled={busy || connected === undefined} onClick={changeConnection}>
      {connected ? <Check className="size-4 text-success" /> : <QrCode className="size-4" />}
      {connected ? 'Disconnect iPhone' : 'Connect iPhone'}
    </Button>
    {error && <p role="alert" className="col-span-full text-warning">{error}</p>}
    <Dialog open={!!code && connected === false} onOpenChange={open => { if (!open) setCode('') }}>
      <DialogContent className="grid max-h-[92dvh] max-w-lg items-center gap-4 overflow-auto p-5 sm:grid-cols-[auto_1fr]">
        <QRCodeSVG value={code} size={208} marginSize={4} level="M" className="mx-auto" title="Room Scanner pairing code" />
        <div>
          <DialogTitle>Connect iPhone</DialogTitle>
          <DialogDescription>Scan this code with your iPhone camera. Tap Connect in Room Scanner to upload all saved and future scans to this account.</DialogDescription>
          <p role="status" className="mt-4 text-xs text-accent">Waiting for iPhone</p>
        </div>
      </DialogContent>
    </Dialog>
  </>
}

type Props = {
  draft?: ScanDraft
  skipped?: number
  onDraft: (draft?: ScanDraft) => void
  onAdd: () => void
  onClose: () => void
}

export default function ScanPanel({ draft, skipped, onDraft, onAdd, onClose }: Props) {
  const { isAuthenticated } = useConvexAuth()
  const scans = useQuery(api.scans.list, isAuthenticated ? {} : 'skip')
  const input = useRef<HTMLInputElement>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  async function load(name: string, source: File | string | null, id: string = crypto.randomUUID()) {
    setLoading(true)
    setError('')
    onDraft()
    try {
      if (!source) throw new Error()
      const file = typeof source === 'string' ? await fetch(source) : source
      if (file instanceof Response && !file.ok) throw new Error()
      if (file instanceof File && file.size > 10_000_000) return setError('Choose a file under 10 MB.')
      const scan = parseScan(JSON.parse(await file.text()))
      // Closing the panel while downloading must discard the result.
      if (!input.current) return
      onDraft({ name, id, scan, thickness: thicknesses.exterior, overrides: new Map() })
    } catch {
      setError(source instanceof File ? 'Choose a RoomPlan JSON file with valid walls.' : 'Could not read this scan. Try again.')
    } finally {
      setLoading(false)
    }
  }

  return <aside aria-label="Scans" className="flex max-h-[58%] shrink-0 flex-col gap-1.5 overflow-y-auto border-t bg-surface p-2 text-xs @min-[42rem]:max-h-full @min-[42rem]:w-72 @min-[42rem]:gap-4 @min-[42rem]:border-t-0 @min-[42rem]:border-l @min-[42rem]:p-4">
    <div className="flex items-center justify-between gap-2">
      <h2 className="text-sm font-semibold">Scans</h2>
      <Button size="icon" variant="ghost" aria-label="Close scans" className="-my-2 -mr-2 size-8" onClick={onClose}><X className="size-4" /></Button>
    </div>
    <div className="max-h-28 shrink-0 overflow-auto @min-[42rem]:max-h-56">
      {draft && !scans?.some(s => s._id === draft.id) && <p className="truncate rounded bg-accent/15 px-2 py-2 text-accent">{draft.name}</p>}
      {scans?.map(s => <Button key={s._id} variant="ghost" disabled={loading} aria-pressed={draft?.id === s._id}
        className={cn('flex w-full justify-between px-2 text-xs', draft?.id === s._id && 'bg-accent/15 text-accent')}
        onClick={() => load(s.name, s.url, s._id)}>
        <span className="truncate">{s.name}</span>
        {draft?.id === s._id && <Check className="size-4 shrink-0" />}
      </Button>)}
      {!draft && !loading && !scans?.length && <p className="text-muted">{!isAuthenticated ? 'Open a RoomPlan file or sign in to connect your iPhone.' : scans ? 'No scans yet. Connect your iPhone or open a RoomPlan file.' : 'Loading scans…'}</p>}
    </div>
    {loading && <p role="status">Reading scan…</p>}
    {error && <p role="alert" className="text-warning">{error}</p>}
    {draft && <>
      <div className="grid grid-cols-[auto_1fr_1fr] items-center gap-1 @min-[42rem]:grid-cols-2">
        <p className="mr-1 text-muted @min-[42rem]:col-span-full">Set all walls</p>
        {Object.values(thicknesses).map(value => <Button variant="outline" key={value}
          aria-pressed={draft.scan.walls.every(w => (draft.overrides.get(w.id) ?? draft.thickness) === value)}
          className="gap-2 px-1 text-xs aria-pressed:border-accent aria-pressed:bg-accent/10"
          onClick={() => onDraft({ ...draft, thickness: value, overrides: new Map() })}>
          <span className={value === thicknesses.exterior ? 'h-2 w-5 bg-accent' : 'h-1 w-5 bg-plastic'} />
          {value * 100} cm
        </Button>)}
      </div>
      {draft.scan.floor.length < 3 && <p role="status" className="text-warning">No floor outline. Check inside dimensions after setting thickness.</p>}
      {skipped === undefined ? <p role="alert" className="text-warning">Walls overlap or collapse. Try another thickness or scan.</p>
        : skipped > 0 && <p role="status" className="text-warning">Skipped {skipped} opening{skipped === 1 ? '' : 's'}. Check doors and windows after import.</p>}
      <Button className="mt-auto" disabled={skipped === undefined} onClick={onAdd}>Add to floor</Button>
    </>}
    <div className={cn('grid gap-1.5', isAuthenticated && 'grid-cols-[2fr_3fr]', !draft && 'mt-auto')}>
      <input ref={input} hidden type="file" accept=".json,application/json" onChange={event => {
        const file = event.target.files?.[0]
        if (file) void load(file.name, file)
        event.target.value = ''
      }} />
      <Button variant="outline" className="gap-1 px-1 text-xs" disabled={loading} onClick={() => input.current?.click()}><FolderOpen className="size-4" />Open file</Button>
      {isAuthenticated && <PhoneConnection />}
    </div>
  </aside>
}
