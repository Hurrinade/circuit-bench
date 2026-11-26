import { Canvas, useThree } from '@react-three/fiber'
import { Suspense, useEffect, useRef, type ReactNode } from 'react'
import { Box3, MathUtils, PerspectiveCamera, Sphere, type Group, type Vector3 } from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'

/** Camera distance at which a sphere of this radius fits the viewport on both axes. */
function fitDistance(camera: PerspectiveCamera, radius: number) {
  const vertical = MathUtils.degToRad(camera.fov) / 2
  const horizontal = Math.atan(Math.tan(vertical) * camera.aspect)
  return radius / Math.sin(Math.min(vertical, horizontal))
}

/**
 * Measures its children, pivots the camera around their center and keeps them fully in view
 * at every angle. Drag empty space to orbit, scroll or pinch to zoom, double click to reset.
 * Objects that need their own drag gesture claim the pointer in onPointerDown (see WiringView);
 * R3F's listener runs before the orbit listener.
 */
function Rig({ home, children }: { home: Vector3; children: ReactNode }) {
  const content = useRef<Group>(null)
  // Current view direction, kept across resizes so a refit does not undo the user's rotation.
  const heading = useRef(home)
  const camera = useThree((state) => state.camera)
  const element = useThree((state) => state.events.connected)
  const invalidate = useThree((state) => state.invalidate)
  const width = useThree((state) => state.size.width)
  const height = useThree((state) => state.size.height)

  useEffect(() => {
    const group = content.current
    if (!group || !(element instanceof HTMLElement) || !(camera instanceof PerspectiveCamera)) return
    group.updateWorldMatrix(true, true)
    const { center, radius } = new Box3().setFromObject(group).getBoundingSphere(new Sphere())
    const distance = fitDistance(camera, radius) * 1.04

    const controls = new OrbitControls(camera, element)
    controls.enablePan = false
    controls.minDistance = distance * 0.45
    controls.maxDistance = distance * 1.3
    controls.minAzimuthAngle = MathUtils.degToRad(-80)
    controls.maxAzimuthAngle = MathUtils.degToRad(80)
    controls.minPolarAngle = MathUtils.degToRad(20)
    controls.maxPolarAngle = MathUtils.degToRad(160)
    controls.target.copy(center)

    const look = (direction: Vector3) => {
      camera.position.copy(center).addScaledVector(direction.clone().normalize(), distance)
      controls.update()
      invalidate()
    }
    const render = () => invalidate()
    const reset = () => look(home)
    look(heading.current)
    controls.addEventListener('change', render)
    element.addEventListener('dblclick', reset)
    return () => {
      heading.current = camera.position.clone().sub(center)
      controls.removeEventListener('change', render)
      element.removeEventListener('dblclick', reset)
      controls.dispose()
    }
  }, [camera, element, invalidate, home, width, height])

  return <group ref={content}>{children}</group>
}

/**
 * Shared 3D stage for every lesson element: lighting, shadow catcher and a fitted orbit camera.
 * `home` is the starting view direction; distance and pivot are fitted to the content.
 */
export function Studio({ children, home }: { children: ReactNode; home: Vector3 }) {
  return (
    <Canvas
      camera={{ fov: 30 }}
      dpr={[1, 1.65]}
      frameloop="demand"
      shadows
      fallback={<p className="px-5 py-10 text-sm text-muted">This browser could not open the 3D view.</p>}
    >
      <hemisphereLight args={['#f4f7ff', '#a6a295', 1.05]} />
      <directionalLight position={[-4, 5, 6]} color="#fff6df" intensity={3.0} castShadow shadow-mapSize={[1024, 1024]} shadow-normalBias={0.02} shadow-radius={3} />
      <directionalLight position={[5, 0, 4]} color="#d8e9ff" intensity={1.35} />
      <directionalLight position={[1, 5, -6]} color="#dceaff" intensity={2.1} />
      <mesh position={[0, 0, -1.25]} receiveShadow>
        <planeGeometry args={[19, 12]} />
        <shadowMaterial opacity={0.17} />
      </mesh>
      {/* One boundary so the rig measures the content only after every model has loaded. */}
      <Suspense fallback={null}>
        <Rig home={home}>{children}</Rig>
      </Suspense>
    </Canvas>
  )
}
