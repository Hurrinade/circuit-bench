import { Plug } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { Vector3 } from 'three'
import { LessonBench } from '../bench/LessonBench'
import { Studio } from '../bench/Studio'
import { FrontOutlet, RearOutlet } from './OutletHardware'
import { PlugTester } from './PlugTester'
import { outletLesson, testerReadout } from './lesson'

const frontHome = new Vector3(1.55, 1.2, 8.6)

/** Wire a Schuko outlet, then plug a digital tester into it; the screen reads the wiring live. */
export function OutletLesson({ heading }: { heading: ReactNode }) {
  const [plugged, setPlugged] = useState(false)
  const [hovered, setHovered] = useState(false)

  return (
    <LessonBench
      lesson={outletLesson}
      heading={heading}
      onReset={() => setPlugged(false)}
      front={({ connections, runTest }) => (
        <div className={hovered ? 'h-full cursor-grab' : 'h-full'} aria-hidden="true">
          <Studio home={frontHome}>
            <FrontOutlet />
            <PlugTester
              plugged={plugged}
              readout={testerReadout(connections)}
              onPlug={(next) => {
                setPlugged(next)
                if (next) runTest()
              }}
              onHover={setHovered}
            />
          </Studio>
        </div>
      )}
      frontStatus={({ connections }) => {
        const readout = testerReadout(connections)
        if (!plugged) return <><Plug className="size-3.5" aria-hidden="true" />Tester unplugged · drag it into the socket</>
        return (
          <>
            <Plug className={readout.ok ? 'size-3.5 text-success' : 'size-3.5 text-warning'} aria-hidden="true" />
            <span className={readout.ok ? 'text-success' : 'text-warning'}>Tester reads {readout.text}</span>
          </>
        )
      }}
      rear={() => <RearOutlet />}
    />
  )
}
