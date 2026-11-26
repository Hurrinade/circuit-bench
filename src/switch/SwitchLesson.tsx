import { Lightbulb } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { Vector3 } from 'three'
import { LessonBench, type BenchState } from '../bench/LessonBench'
import { Studio } from '../bench/Studio'
import { FrontSwitch, RearSwitch } from './SwitchHardware'
import { switchLesson, type Terminal, type Traveler } from './lesson'

type SwitchState = BenchState<'L' | 'lamp', Terminal>

const frontHome = new Vector3(1.2, 1.1, 8.6)

/** Wire a one-way light switch; after a passing test the rocker lights a virtual lamp. */
export function SwitchLesson({ heading }: { heading: ReactNode }) {
  const [traveler, setTraveler] = useState<Traveler>('1')
  const [hovered, setHovered] = useState(false)
  // The lamp lights once the test passed and the rocker connects L to the lamp wire's terminal.
  const isLit = ({ connections, tested }: SwitchState) => tested && connections.lamp?.terminal === traveler

  return (
    <LessonBench
      lesson={switchLesson}
      heading={heading}
      front={(state) => (
        <div className={hovered ? 'h-full cursor-pointer' : 'h-full'} aria-hidden="true">
          <Studio home={frontHome}>
            <FrontSwitch
              traveler={traveler}
              lit={isLit(state)}
              onToggle={() => setTraveler(traveler === '1' ? '2' : '1')}
              onHover={setHovered}
            />
          </Studio>
        </div>
      )}
      frontStatus={(state) => (
        <>
          <Lightbulb className={isLit(state) ? 'size-3.5 text-success' : 'size-3.5'} aria-hidden="true" />
          {isLit(state) ? <span className="text-success">Lamp on</span> : 'Lamp off'}
        </>
      )}
      rear={({ connections }) => (
        // A lever stays lifted while its wire is in but not yet locked.
        <RearSwitch open={Object.values(connections).flatMap((item) => item && !item.clamped ? [item.terminal] : [])} />
      )}
    />
  )
}
