import type { LucideIcon } from 'lucide-react'
import { ClipboardList, Layers, Network, SquareDot, Waypoints, Cable, CircleQuestionMark, CircuitBoard, Combine, Hand, Lightbulb, Move, Power, PowerOff, Scan, Spline, Square, SquareDashed, ToggleRight, Trash, Undo2, Wrench, ZapOff, ZoomIn } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { Kbd } from '@/components/ui/kbd'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'

type HelpItem = { icon: LucideIcon; title: string; keys?: readonly string[]; text: string }
type Topic = { id: string; label: string; items: readonly HelpItem[] }

// Everything the planner responds to, by tab. Keep in sync with PlanCanvas, PlanPage, BoxBench and BoardBench.
const topics: readonly Topic[] = [
  {
    id: 'navigate',
    label: 'Navigate',
    items: [
      { icon: Layers, title: 'Places and floors', text: 'Use + in Places for a new project. Open the floor name in the header to add, rename or remove independent floor plans.' },
      { icon: Network, title: 'Trace a circuit', text: 'Pick a circuit in Explorer to highlight its cable paths. Each trace stops at the board and ignores terminal wiring.' },
      { icon: ClipboardList, title: 'Materials', text: 'Count devices and measure cable routes across floors. Bends count toward length. Vertical drops and slack are excluded.' },
      { icon: Hand, title: 'Pan', keys: ['Middle-drag', '2 fingers'], text: 'Choose Pan to move around the plan. With the power on, dragging empty space pans too.' },
      { icon: ZoomIn, title: 'Zoom', keys: ['Scroll', 'Pinch'], text: 'Zooms around the pointer, so aim at what you want closer.' },
      { icon: Scan, title: 'Fit', keys: ['Double click'], text: 'Brings the whole plan back into view.' },
      { icon: SquareDashed, title: 'Select', keys: ['Drag'], text: 'Drag on empty space to box-select rooms, cables and devices.' },
    ],
  },
  {
    id: 'edit',
    label: 'Edit',
    items: [
      { icon: Wrench, title: 'Wire a box', keys: ['Click'], text: 'Click a device to open its box and connect the wires from the back. The power has to be off.' },
      { icon: Move, title: 'Move', keys: ['Drag'], text: 'Drag a selection to move everything in it together.' },
      { icon: Trash, title: 'Delete', keys: ['Delete', 'Backspace'], text: 'Removes the selection. Esc clears it instead.' },
      { icon: Undo2, title: 'Undo and redo', text: 'Use the header arrows for the last 50 edits, including wiring, resets and floor changes. History lasts until you leave the place.' },
    ],
  },
  {
    id: 'draw',
    label: 'Draw',
    items: [
      { icon: Square, title: 'Room', keys: ['Drag'], text: 'Drag on the grid in 0.5 m steps. Select a room and drag its corner to resize it. Rename it in Explorer.' },
      { icon: Lightbulb, title: 'Lamp, switch, socket', keys: ['Click'], text: 'Pick one and click the plan, or drag it straight from the dock.' },
      { icon: SquareDot, title: 'Junction box', text: 'Branch up to three cables. Open the box to join individual wires. A cable crossing alone creates no connection.' },
      { icon: Cable, title: 'Cable', text: 'Drag between devices or tap the start, bends and destination. Select the cable to drag a bend or reroute it without losing wiring.' },
      { icon: Waypoints, title: 'Connect', text: 'Pick a room, a board or junction and a group. Review dashed paths before adding them. Only devices without cables are included. Terminals stay unwired.' },
    ],
  },
  {
    id: 'board',
    label: 'Board',
    items: [
      { icon: CircuitBoard, title: 'Main board', keys: ['Click'], text: 'Click the supply. The first time, pick a 1-phase or 3-phase board.' },
      { icon: Move, title: 'Modules', keys: ['Drag'], text: 'Drag a module from the palette onto the rail, or tap it to add it at the end. Drag modules along the rail to rearrange them.' },
      { icon: Cable, title: 'Wire', keys: ['Drag'], text: 'Drag a conductor tip onto a terminal, or tap the wire and then the terminal. Drag it off to pull it out.' },
      { icon: Wrench, title: 'Tighten', keys: ['Tap'], text: 'Tap a terminal to tighten or loosen its screw. Only tight terminals conduct.' },
      { icon: Spline, title: 'Jumper', keys: ['Drag'], text: 'Pick a colour, then drag from one terminal to another to lay a wire inside the board.' },
      { icon: Combine, title: 'Comb bar', keys: ['Drag'], text: 'Pick Comb and drag across the inputs of neighbouring single-pole breakers.' },
      { icon: Trash, title: 'Remove', keys: ['Delete'], text: 'Select a module, comb or wire and press Delete, or use Remove in the toolbar.' },
    ],
  },
  {
    id: 'power',
    label: 'Test',
    items: [
      { icon: Power, title: 'Simulate', text: 'Flip switches and inspect simulated lamps and socket readings. This model cannot verify a real installation or local code compliance.' },
      { icon: ZapOff, title: 'Trip', text: 'A short trips the breaker feeding it; current leaking to earth or coming back past an RCD trips that RCD. A fault nothing can stop blows the main fuse and turns the power off.' },
      { icon: ToggleRight, title: 'Switch modules', keys: ['Click'], text: "Open the main board to switch modules back on from its front, or press T to test an RCD." },
      { icon: PowerOff, title: 'Stop simulation', text: 'Needed to edit the plan, open boxes and wire the board.' },
    ],
  },
]

/** The "?" button in the planner header: a tabbed dialog of every gesture, tool and the power switch. */
export function PlanHelp() {
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button variant="ghost" className="px-2.5" aria-label="How to use the planner">
          <CircleQuestionMark className="size-4" aria-hidden="true" />
        </Button>
      </DialogTrigger>
      <DialogContent aria-describedby={undefined} className="max-h-[calc(100dvh-2rem)] max-w-xl overflow-y-auto">
        <DialogTitle className="text-lg">How to use the planner</DialogTitle>
        <Tabs defaultValue={topics[0].id} className="mt-4">
          <TabsList className="justify-between gap-1 border-b border-border">
            {topics.map(({ id, label }) => (
              <TabsTrigger key={id} value={id} className="my-0 -mb-px min-h-10 text-xs sm:text-sm">{label}</TabsTrigger>
            ))}
          </TabsList>
          {/* Every tab stays mounted in one grid cell, so the dialog keeps the tallest tab's height. */}
          <div className="mt-4 grid">
            {topics.map(({ id, items }) => (
              <TabsContent key={id} value={id} forceMount className="[grid-area:1/1] data-[state=inactive]:invisible">
                <ul className="grid gap-1">
                  {items.map(({ icon: Icon, title, keys, text }) => (
                    <li key={title} className="grid grid-cols-[2.5rem_1fr] items-start gap-3.5 rounded-md p-2.5 odd:bg-raised/45">
                      <span className="flex size-10 items-center justify-center rounded-lg bg-raised text-accent">
                        <Icon className="size-4.5" aria-hidden="true" />
                      </span>
                      <div className="min-w-0">
                        <p className="flex flex-wrap items-center gap-1.5 text-sm font-semibold">
                          {title}
                          {keys?.map((key) => <Kbd key={key}>{key}</Kbd>)}
                        </p>
                        <p className="mt-1 text-[13px] leading-relaxed text-muted">{text}</p>
                      </div>
                    </li>
                  ))}
                </ul>
              </TabsContent>
            ))}
          </div>
        </Tabs>
      </DialogContent>
    </Dialog>
  )
}
