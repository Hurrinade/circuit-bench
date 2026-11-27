import { useMutation } from 'convex/react'
import { Ellipsis, House, Pencil, Plus, Trash } from 'lucide-react'
import { useId, useState, type FormEvent } from 'react'
import { api } from '../../convex/_generated/api'
import type { Id } from '../../convex/_generated/dataModel'
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogTitle } from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { Input } from '@/components/ui/input'
import {
  SidebarGroup,
  SidebarGroupAction,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuAction,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSkeleton,
  useSidebar,
} from '@/components/ui/sidebar'
import { firstFlatName, nextFlatName, openFlat, useFlats, type Flat, type FlatView } from './flats'

type FlatsGroupProps = {
  /** The planner view while it is on screen, else null. */
  open: FlatView | null
  /** Shows a flat in the planner; null opens the browser's flat. */
  onOpen: (planId: Id<'plans'> | null) => void
}

/**
 * The Build group of the sidebar. Signed in it lists the account's flats, with "+" to start one
 * and a menu on each to rename or delete it. Signed out it is the browser's single flat.
 */
export function FlatsGroup({ open, onOpen }: FlatsGroupProps) {
  const flats = useFlats()
  const create = useMutation(api.plans.create)
  const remove = useMutation(api.plans.remove)
  const { isMobile } = useSidebar()
  const [editing, setEditing] = useState<{ action: 'rename' | 'delete'; flat: Flat } | null>(null)
  const shown = open && flats ? openFlat(flats, open.planId) : undefined

  async function start(list: readonly Flat[]) {
    onOpen(await create({ name: nextFlatName(list) }))
  }

  // Moves off the flat before it goes, and keeps the account at one flat or more.
  async function confirmDelete(list: readonly Flat[], flat: Flat) {
    const next = list.find((other) => other._id !== flat._id)?._id ?? await create({ name: firstFlatName })
    if (shown?._id === flat._id) onOpen(next)
    await remove({ id: flat._id })
  }

  return (
    <SidebarGroup>
      <SidebarGroupLabel>Build</SidebarGroupLabel>
      {flats && (
        <SidebarGroupAction title="New flat" onClick={() => void start(flats)}>
          <Plus aria-hidden="true" />
          <span className="sr-only">New flat</span>
        </SidebarGroupAction>
      )}
      <SidebarMenu>
        {flats === undefined && <SidebarMenuSkeleton showIcon />}
        {flats === null && (
          <SidebarMenuItem>
            <SidebarMenuButton isActive={open !== null} tooltip={firstFlatName} onClick={() => onOpen(null)}>
              <House aria-hidden="true" />
              <span>{firstFlatName}</span>
            </SidebarMenuButton>
          </SidebarMenuItem>
        )}
        {/* An account without flats (only old test accounts) gets its first one on click. */}
        {flats?.length === 0 && (
          <SidebarMenuItem>
            <SidebarMenuButton tooltip={firstFlatName} onClick={() => void start(flats)}>
              <House aria-hidden="true" />
              <span>{firstFlatName}</span>
            </SidebarMenuButton>
          </SidebarMenuItem>
        )}
        {flats?.map((flat) => (
          <SidebarMenuItem key={flat._id}>
            <SidebarMenuButton isActive={flat._id === shown?._id} tooltip={flat.name} onClick={() => onOpen(flat._id)}>
              <House aria-hidden="true" />
              <span>{flat.name}</span>
            </SidebarMenuButton>
            {/* Not modal, so the dialogs it opens get the pointer back when they close. */}
            <DropdownMenu modal={false}>
              <DropdownMenuTrigger asChild>
                <SidebarMenuAction showOnHover>
                  <Ellipsis aria-hidden="true" />
                  <span className="sr-only">{flat.name} options</span>
                </SidebarMenuAction>
              </DropdownMenuTrigger>
              <DropdownMenuContent side={isMobile ? 'bottom' : 'right'} align={isMobile ? 'end' : 'start'} className="min-w-40">
                <DropdownMenuItem onSelect={() => setEditing({ action: 'rename', flat })}>
                  <Pencil className="size-4 text-muted" aria-hidden="true" />Rename
                </DropdownMenuItem>
                <DropdownMenuItem className="text-warning" onSelect={() => setEditing({ action: 'delete', flat })}>
                  <Trash className="size-4" aria-hidden="true" />Delete
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </SidebarMenuItem>
        ))}
      </SidebarMenu>
      {flats === null && <p className="px-2 pt-1.5 text-xs text-muted group-data-[collapsible=icon]:hidden">Sign in to keep more than one flat.</p>}

      <Dialog open={editing?.action === 'rename'} onOpenChange={(isOpen) => !isOpen && setEditing(null)}>
        <DialogContent aria-describedby={undefined}>
          <DialogTitle>Rename flat</DialogTitle>
          {editing && <RenameForm key={editing.flat._id} flat={editing.flat} onDone={() => setEditing(null)} />}
        </DialogContent>
      </Dialog>

      <AlertDialog open={editing?.action === 'delete'} onOpenChange={(isOpen) => !isOpen && setEditing(null)}>
        <AlertDialogContent>
          <AlertDialogTitle>Delete {editing?.flat.name}?</AlertDialogTitle>
          <AlertDialogDescription>Its rooms, devices and box wiring are removed for good.</AlertDialogDescription>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (editing && flats) void confirmDelete(flats, editing.flat)
              }}
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </SidebarGroup>
  )
}

/** Name field for the rename dialog; saves on submit, then closes it. */
function RenameForm({ flat, onDone }: { flat: Flat; onDone: () => void }) {
  const rename = useMutation(api.plans.rename)
  const [name, setName] = useState(flat.name)
  const [pending, setPending] = useState(false)
  const [failed, setFailed] = useState(false)
  const inputId = useId()

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setPending(true)
    setFailed(false)
    try {
      await rename({ id: flat._id, name })
      onDone()
    } catch {
      setFailed(true)
      setPending(false)
    }
  }

  return (
    <form onSubmit={submit} className="mt-5">
      <label htmlFor={inputId} className="mb-1.5 block text-sm text-muted">Name</label>
      <Input id={inputId} value={name} onChange={(event) => setName(event.target.value)} maxLength={60} autoFocus disabled={pending} />
      <p role="alert" className="mt-2 min-h-5 text-sm text-warning">{failed && 'Could not rename the flat. Try again.'}</p>
      <Button type="submit" className="mt-2 w-full" disabled={pending || name.trim() === ''}>Save</Button>
    </form>
  )
}
