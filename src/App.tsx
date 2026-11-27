import { ChevronDown, Zap } from 'lucide-react'
import { useState } from 'react'
import { DropdownMenu, DropdownMenuContent, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuTrigger } from './components/ui/DropdownMenu'
import { OutletLesson } from './outlet/OutletLesson'
import { PlanPage } from './plan/PlanPage'
import { SwitchLesson } from './switch/SwitchLesson'

const lessons = [
  { id: 'outlet', title: 'Connect a Schuko outlet', Lesson: OutletLesson },
  { id: 'switch', title: 'Wire a light switch', Lesson: SwitchLesson },
  { id: 'plan', title: 'My flat', Lesson: PlanPage },
] as const

type LessonId = (typeof lessons)[number]['id']

export function App() {
  const [current, setCurrent] = useState<LessonId>('outlet')
  const { id, title, Lesson } = lessons.find((lesson) => lesson.id === current) ?? lessons[0]

  // The title opens the lesson picker.
  const heading = (
    <DropdownMenu>
      <h1 className="text-lg font-semibold tracking-tight sm:text-xl">
        <DropdownMenuTrigger className="-ml-1.5 flex min-h-10 items-center gap-2.5 rounded-md px-1.5 hover:bg-raised focus-visible:outline-2 focus-visible:outline-accent data-[state=open]:bg-raised">
          <Zap aria-hidden="true" className="size-4.5 shrink-0 fill-accent text-accent" />
          {title}
          <ChevronDown aria-hidden="true" className="size-4 shrink-0 text-muted" />
        </DropdownMenuTrigger>
      </h1>
      <DropdownMenuContent align="start">
        <DropdownMenuRadioGroup value={current} onValueChange={(value) => setCurrent(lessons.find((lesson) => lesson.id === value)?.id ?? current)}>
          {lessons.map((lesson) => (
            <DropdownMenuRadioItem key={lesson.id} value={lesson.id}>{lesson.title}</DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )

  // A fresh key per lesson resets its wiring state. The flat plan keeps its own in storage.
  return <Lesson key={id} heading={heading} />
}
