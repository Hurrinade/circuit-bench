import { Lightbulb } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { Vector3 } from 'three'
import { LessonBench, type BenchState } from '../bench/LessonBench'
import { Studio } from '../bench/Studio'
import { LampBlock } from './LampHardware'
import { FrontSwitch, RearSwitch } from './SwitchHardware'
import { switchLesson, type Terminal, type Traveler, type Wire } from './lesson'

type SwitchState = BenchState<Wire, Terminal>

const frontHome = new Vector3(1.2, 1.1, 8.6)

/**
 * Wire a one-way light switch and the lamp it controls. The first rocker press tests the
 * wiring; once it passes, the rocker lights the lamp from the position that
 * connects L to the switched line's terminal.
 */
export function SwitchLesson({ heading }: { heading: ReactNode }) {
  const [traveler, setTraveler] = useState<Traveler>('1')
  const [hovered, setHovered] = useState(false)
  const isLit = ({ connections, tested }: SwitchState) => tested && connections.switched?.terminal === traveler

  function press({ tested, runTest }: SwitchState) {
    setTraveler(traveler === '1' ? '2' : '1')
    if (!tested) runTest()
  }

  return (
    <LessonBench
      lesson={switchLesson}
      heading={heading}
      front={(state) => (
        <div className={hovered ? 'h-full cursor-pointer' : 'h-full'} aria-hidden="true">
          <Studio home={frontHome}>
            <FrontSwitch traveler={traveler} lit={isLit(state)} onToggle={() => press(state)} onHover={setHovered} />
          </Studio>
        </div>
      )}
      frontStatus={(state) => (
        <>
          <Lightbulb className={isLit(state) ? 'size-3.5 text-success' : 'size-3.5'} aria-hidden="true" />
          {isLit(state) ? <span className="text-success">Lamp on</span> : state.tested ? 'Lamp off' : 'Lamp off · press the switch to test'}
        </>
      )}
      rear={(board, { connections }) => board === 'lamp' ? <LampBlock /> : (
        // A lever stays lifted while its wire is in but not yet locked.
        <RearSwitch open={Object.values(connections).flatMap((item) => item && !item.clamped ? [item.terminal] : [])} />
      )}
    />
  )
}
