import { Cable, CircuitBoard, ClipboardList, LampCeiling, Lightbulb, Network, Plug, SquareDot, Unplug, Waypoints } from 'lucide-react'
import { useState, type ComponentType } from 'react'
import { SidebarInset, SidebarProvider } from '@/components/ui/sidebar'
import { BoardLesson } from './board/BoardLesson'
import { OutletLesson } from './outlet/OutletLesson'
import { JunctionLesson, ConnectorLesson, LampLesson } from './plan/PartLesson'
import { CableLesson, EstimateLesson, RoomLesson, TraceLesson } from './plan/PlanLesson'
import { usePlaces, type FlatView } from './plan/flats'
import { FlatsGroup } from './plan/FlatsGroup'
import { PlanPage } from './plan/PlanPage'
import { AppSidebar, type NavItem } from './shell/AppSidebar'
import { SwitchLesson } from './switch/SwitchLesson'

// Every lesson, grouped as the sidebar shows them. A new lesson is one entry here.
const groups = [
  {
    label: 'Lessons',
    items: [
      { id: 'outlet', title: 'Schuko outlet', icon: Plug, Screen: OutletLesson },
      { id: 'switch', title: 'Light switch', icon: Lightbulb, Screen: SwitchLesson },
      { id: 'lamp', title: 'Lamp terminal block', icon: LampCeiling, Screen: LampLesson },
      { id: 'connector', title: 'Lever connector', icon: Unplug, Screen: ConnectorLesson },
      { id: 'junction', title: 'Junction box', icon: SquareDot, Screen: JunctionLesson },
      { id: 'board', title: 'Distribution board', icon: CircuitBoard, Screen: BoardLesson },
    ],
  },
  {
    label: 'Plan lessons',
    items: [
      { id: 'cable', title: 'Cable routing', icon: Cable, Screen: CableLesson },
      { id: 'room', title: 'Connect a room', icon: Waypoints, Screen: RoomLesson },
      { id: 'trace', title: 'Trace a circuit', icon: Network, Screen: TraceLesson },
      { id: 'estimate', title: 'Material estimates', icon: ClipboardList, Screen: EstimateLesson },
    ],
  },
] as const satisfies readonly { label: string; items: readonly (NavItem & { Screen: ComponentType })[] }[]

type Lesson = (typeof groups)[number]['items'][number]
/** What the main area shows: a lesson, or the planner with the place picked in the sidebar. */
type View = { screen: Lesson['id'] } | FlatView

const lessons = groups.flatMap<Lesson>((group) => group.items)

export function App() {
  const [view, setView] = useState<View>({ screen: 'plan', planId: null })
  const places = usePlaces()
  const place = places.list === null ? null : places.list?.find(p => view.screen === 'plan' && p._id === view.planId) ?? places.list?.[0]
  const lesson = lessons.find((item) => item.id === view.screen)

  return (
    <SidebarProvider defaultOpen>
      <AppSidebar groups={groups} current={lesson?.id ?? null} onSelect={(screen) => setView({ screen })}>
        <FlatsGroup places={places} active={view.screen === 'plan' ? place?._id : undefined} onOpen={(planId) => setView({ screen: 'plan', planId })} />
      </AppSidebar>
      <SidebarInset>
        {/* A fresh key per lesson resets its wiring. Each place has independent editor history. */}
        {view.screen === 'plan' ? <PlanPage key={place?._id} place={place} /> : lesson && <lesson.Screen key={lesson.id} />}
      </SidebarInset>
    </SidebarProvider>
  )
}
