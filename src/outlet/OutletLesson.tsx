import { Plug } from 'lucide-react'
import type { ReactNode } from 'react'
import { Vector3 } from 'three'
import { LessonBench } from '../bench/LessonBench'
import { Studio } from '../bench/Studio'
import { FrontOutlet, RearOutlet } from './OutletHardware'
import { outletLesson } from './lesson'

const frontHome = new Vector3(1.55, 1.2, 8.6)

/** Wire a Schuko outlet; a passing test plugs in a virtual tester. */
export function OutletLesson({ heading }: { heading: ReactNode }) {
  return (
    <LessonBench
      lesson={outletLesson}
      heading={heading}
      front={({ tested }) => (
        <div className="h-full" aria-hidden="true">
          <Studio home={frontHome}>
            <FrontOutlet tested={tested} />
          </Studio>
        </div>
      )}
      frontStatus={({ tested }) => (
        <>
          <Plug className={tested ? 'size-3.5 text-success' : 'size-3.5'} aria-hidden="true" />
          {tested ? <span className="text-success">Tester on</span> : 'Tester off'}
        </>
      )}
      rear={() => <RearOutlet />}
    />
  )
}
