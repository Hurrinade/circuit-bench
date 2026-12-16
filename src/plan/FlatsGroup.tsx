import { Ellipsis, House, Pencil, Plus, Trash } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogTitle } from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { Input } from '@/components/ui/input'
import { SidebarGroup, SidebarGroupAction, SidebarGroupLabel, SidebarMenu, SidebarMenuAction, SidebarMenuButton, SidebarMenuItem, SidebarMenuSkeleton, useSidebar } from '@/components/ui/sidebar'
import type { Flat, Places } from './flats'

type Props = { places: Places; active?: string; onOpen: (id: string) => void }

export function FlatsGroup({ places, active, onOpen }: Props) {
  const { isMobile, setOpenMobile } = useSidebar()
  const [editing, setEditing] = useState<'new' | Flat | null>(null)
  const [deleting, setDeleting] = useState<Flat | null>(null)
  const [error, setError] = useState('')
  const [pending, setPending] = useState(false)
  const { list } = places

  function open(id: string) {
    onOpen(id)
    setOpenMobile(false)
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const name = String(new FormData(event.currentTarget).get('name')).trim()
    if (!editing || !name || pending) return
    setPending(true)
    try {
      if (editing === 'new') open(await places.create(name))
      else await places.rename(editing, name)
      setEditing(null)
    } catch {
      setError('Could not save this place. Try again.')
    } finally {
      setPending(false)
    }
  }

  async function remove() {
    if (!deleting || pending) return
    setPending(true)
    try {
      await places.remove(deleting)
      setDeleting(null)
    } catch {
      setError('Could not remove this place.')
    } finally {
      setPending(false)
    }
  }

  return (
    <SidebarGroup>
      <SidebarGroupLabel>Places</SidebarGroupLabel>
      <SidebarGroupAction disabled={!list} aria-label="New place" onClick={() => { setError(''); setEditing('new') }}><Plus /></SidebarGroupAction>
      <SidebarMenu>
        {list === undefined && <SidebarMenuSkeleton showIcon />}
        {list?.map(place => (
          <SidebarMenuItem key={place._id}>
            <SidebarMenuButton isActive={active === place._id} tooltip={place.name} onClick={() => open(place._id)}>
              <House /><span>{place.name}</span>
            </SidebarMenuButton>
            <DropdownMenu modal={false}>
              <DropdownMenuTrigger asChild>
                <SidebarMenuAction showOnHover aria-label={place.name + ' options'}><Ellipsis /></SidebarMenuAction>
              </DropdownMenuTrigger>
              <DropdownMenuContent side={isMobile ? 'bottom' : 'right'} className="min-w-40">
                <DropdownMenuItem onSelect={() => { setError(''); setEditing(place) }}><Pencil className="size-4" />Rename</DropdownMenuItem>
                <DropdownMenuItem className="text-warning" onSelect={() => { setError(''); setDeleting(place) }}><Trash className="size-4" />Delete</DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </SidebarMenuItem>
        ))}
        {list?.length === 0 && <SidebarMenuItem><SidebarMenuButton onClick={() => { setError(''); setEditing('new') }} tooltip="New place"><Plus />New place</SidebarMenuButton></SidebarMenuItem>}
      </SidebarMenu>
      <Dialog open={!!editing} onOpenChange={value => !value && !pending && setEditing(null)}>
        <DialogContent aria-describedby={undefined}>
          <DialogTitle>{editing === 'new' ? 'New place' : 'Rename place'}</DialogTitle>
          <form onSubmit={submit} className="mt-4 grid gap-3">
            <Input required name="name" aria-label="Place name" placeholder="Place name" autoFocus maxLength={60} defaultValue={editing && editing !== 'new' ? editing.name : ''} />
            {error && <p role="alert" className="text-warning">{error}</p>}
            <Button disabled={pending} type="submit">Save</Button>
          </form>
        </DialogContent>
      </Dialog>
      <AlertDialog open={!!deleting} onOpenChange={value => !value && !pending && setDeleting(null)}>
        <AlertDialogContent>
          <AlertDialogTitle>Delete {deleting?.name}?</AlertDialogTitle>
          <AlertDialogDescription>This permanently removes all floors, devices and wiring in this place.</AlertDialogDescription>
          {error && <p role="alert" className="text-warning">{error}</p>}
          <AlertDialogFooter>
            <AlertDialogCancel disabled={pending}>Cancel</AlertDialogCancel>
            <AlertDialogAction disabled={pending} onClick={event => { event.preventDefault(); void remove() }}>Delete</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </SidebarGroup>
  )
}
