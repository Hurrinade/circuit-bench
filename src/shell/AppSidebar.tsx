import type { LucideIcon } from 'lucide-react'
import { Zap } from 'lucide-react'
import type { ReactNode } from 'react'
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail,
  useSidebar,
} from '@/components/ui/sidebar'
import { AccountMenu } from './Account'

export type NavItem<Id extends string = string> = { id: Id; title: string; icon: LucideIcon }
export type NavGroup<Id extends string = string> = { label: string; items: readonly NavItem<Id>[] }

type AppSidebarProps<Id extends string> = {
  groups: readonly NavGroup<Id>[]
  /** The open item; null while a screen from `children` is open. */
  current: Id | null
  onSelect: (id: Id) => void
  /** Groups with their own items and actions, before the lessons. */
  children?: ReactNode
}

/** App navigation in labelled groups, with the account at the bottom. Collapses to icons. */
export function AppSidebar<Id extends string>({ groups, current, onSelect, children }: AppSidebarProps<Id>) {
  const { setOpenMobile } = useSidebar()
  return (
    <Sidebar collapsible="icon">
      <SidebarHeader>
        <div className="flex h-10 items-center gap-2.5 px-2 font-semibold tracking-tight text-foreground group-data-[collapsible=icon]:px-1.5">
          <Zap aria-hidden="true" className="size-4.5 shrink-0 fill-accent text-accent" />
          <span className="truncate group-data-[collapsible=icon]:hidden">Circuit Bench</span>
        </div>
      </SidebarHeader>
      <SidebarContent>
        {children}
        {groups.map((group) => (
          <SidebarGroup key={group.label}>
            <SidebarGroupLabel>{group.label}</SidebarGroupLabel>
            <SidebarMenu>
              {group.items.map(({ id, title, icon: Icon }) => (
                <SidebarMenuItem key={id}>
                  <SidebarMenuButton isActive={id === current} tooltip={title} onClick={() => { onSelect(id); setOpenMobile(false) }}>
                    <Icon aria-hidden="true" />
                    <span>{title}</span>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              ))}
            </SidebarMenu>
          </SidebarGroup>
        ))}
      </SidebarContent>
      <SidebarFooter>
        <AccountMenu />
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  )
}
