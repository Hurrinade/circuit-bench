import { Lightbulb, Plug } from 'lucide-react'
import { useState, type ComponentType } from 'react'
import { SidebarInset, SidebarProvider } from '@/components/ui/sidebar'
import { OutletLesson } from './outlet/OutletLesson'
import type { FlatView } from './plan/flats'
import { FlatsGroup } from './plan/FlatsGroup'
import { PlanPage } from './plan/PlanPage'
import { AppSidebar, type NavItem } from './shell/AppSidebar'
import { SwitchLesson } from './switch/SwitchLesson'

// Every lesson, grouped as the sidebar shows them. A new lesson is one entry here.
// The Build group lists flats, which come from the account, so FlatsGroup draws it.
const groups = [
  {
    label: 'Lessons',
    items: [
      { id: 'outlet', title: 'Schuko outlet', icon: Plug, Screen: OutletLesson },
      { id: 'switch', title: 'Light switch', icon: Lightbulb, Screen: SwitchLesson },
    ],
  },
] as const satisfies readonly { label: string; items: readonly (NavItem & { Screen: ComponentType })[] }[]

type Lesson = (typeof groups)[number]['items'][number]
/** What the main area shows: a lesson, or the planner with the flat picked in the sidebar. */
type View = { screen: Lesson['id'] } | FlatView

const lessons = groups.flatMap<Lesson>((group) => group.items)

export function App() {
  const [view, setView] = useState<View>({ screen: 'outlet' })
  const lesson = lessons.find((item) => item.id === view.screen)

  return (
    <SidebarProvider defaultOpen={false}>
      <AppSidebar groups={groups} current={lesson?.id ?? null} onSelect={(screen) => setView({ screen })}>
        <FlatsGroup open={view.screen === 'plan' ? view : null} onOpen={(planId) => setView({ screen: 'plan', planId })} />
      </AppSidebar>
      <SidebarInset>
        {/* A fresh key per lesson resets its wiring. The planner keys its editor by flat itself. */}
        {view.screen === 'plan' ? <PlanPage planId={view.planId} /> : lesson && <lesson.Screen key={lesson.id} />}
      </SidebarInset>
    </SidebarProvider>
  )
}
