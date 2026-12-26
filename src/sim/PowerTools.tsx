import { Cable, CircuitBoard, Lightbulb, Route, Zap } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

const tools = [
  { id: 'board', label: 'Board', icon: CircuitBoard },
  { id: 'lamp', label: 'Lamp', icon: Lightbulb },
  { id: 'route', label: 'Route', icon: Route },
  { id: 'cable', label: 'Cable', icon: Cable },
  { id: 'test', label: 'Test', icon: Zap },
] as const
export type PowerTool = typeof tools[number]['id']

export function PowerTools({ tool, choose }: { tool?: PowerTool; choose: (tool: PowerTool) => void }) {
  return <div className={cn('flex gap-0.5', tool ? '@max-[25rem]:w-full' : 'order-3 @max-[47rem]:w-full @min-[47rem]:order-none @min-[47rem]:ml-1 @min-[47rem]:border-l @min-[47rem]:pl-1')}>
    {tools.map(({ id, label, icon: Icon }) => <Button key={id} variant="ghost" aria-pressed={tool === id}
      className={cn('min-h-12 w-12 flex-1 flex-col gap-0.5 px-0 text-[11px] @max-[47rem]:min-h-9 @min-[22rem]:@max-[47rem]:flex-row @min-[22rem]:@max-[47rem]:gap-1 @max-[22rem]:min-h-11',
        tool === id && 'bg-accent/15 text-accent')} onClick={() => choose(id)}>
      <Icon className="size-4 shrink-0 @min-[47rem]:size-5" />{label}
    </Button>)}
  </div>
}
