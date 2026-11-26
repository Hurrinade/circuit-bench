import { useLoader, type ThreeEvent } from '@react-three/fiber'
import { Mesh } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { FrontPlate, RearPlate, white } from '../bench/MosaicPlate'
import type { Terminal, Traveler } from './lesson'

// Legrand Mosaic 077011L, tessellated from the STEP model linked on the manufacturer's product page.
// Same scale and mounting plane as the outlet model.
const modelUrl = `${import.meta.env.BASE_URL}models/mosaic-077011L.glb`

// The CAD lies 90° off the installed orientation; Legrand's wiring diagram has the levers at
// the top and bottom edges. Turned this way, the CAD levers map to the terminals like this.
const leverTerminal: Record<string, Terminal> = {
  'lever-right-bottom': 'N',
  'lever-right-top': '1',
  'lever-left-bottom': 'L',
  'lever-left-top': '2',
}
const installed = [0, 0, Math.PI / 2] as const

// Pivots in model units (CAD x, CAD z), and how far a lever swings open.
const leverPivot = { x: 0.867, z: -1.042 }
const leverOpen = 0.85
// The rocker tips about the CAD y axis; the CAD shows the L-1 position.
const rockerPivotZ = -0.175
const rockerTravel = 0.1875

type MechanismProps = {
  traveler?: Traveler
  /** Terminals whose lever is lifted. */
  open?: readonly Terminal[]
  onToggle?: () => void
  onHover?: (hovered: boolean) => void
}

function SwitchMechanism({ traveler = '1', open = [], onToggle, onHover }: MechanismProps) {
  const { scene } = useLoader(GLTFLoader, modelUrl)
  const parts = scene.children.filter((part) => part instanceof Mesh)
  const press = onToggle && ((event: ThreeEvent<MouseEvent>) => {
    event.stopPropagation()
    onToggle()
  })

  return (
    <group rotation={installed} dispose={null}>
      <group position={[0, 0, rockerPivotZ]} rotation={[0, traveler === '2' ? rockerTravel : 0, 0]}>
        {parts.filter((part) => part.name.startsWith('rocker')).map((part) => (
          <mesh
            key={part.name}
            geometry={part.geometry}
            position={[0, 0, -rockerPivotZ]}
            castShadow
            receiveShadow
            onClick={press}
            onPointerOver={onHover && (() => onHover(true))}
            onPointerOut={onHover && (() => onHover(false))}
          >
            <meshStandardMaterial color={white} roughness={0.31} metalness={0.02} />
          </mesh>
        ))}
      </group>
      {parts.filter((part) => !part.name.startsWith('rocker')).map((part) => {
        const terminal = leverTerminal[part.name]
        if (!terminal) {
          return <mesh key={part.name} geometry={part.geometry} material={part.material} castShadow receiveShadow />
        }
        const side = part.name.startsWith('lever-right') ? 1 : -1
        return (
          <group
            key={part.name}
            position={[side * leverPivot.x, 0, leverPivot.z]}
            rotation={[0, open.includes(terminal) ? -side * leverOpen : 0, 0]}
          >
            <mesh geometry={part.geometry} material={part.material} position={[-side * leverPivot.x, 0, -leverPivot.z]} castShadow />
          </group>
        )
      })}
    </group>
  )
}

/** Glass bulb on a pendant cord, lit when the switched line reaches it. */
function Lamp({ lit }: { lit: boolean }) {
  return (
    <group position={[2.95, 0.5, 0.35]} scale={1.35}>
      <mesh position={[0, 1.05, 0]}>
        <cylinderGeometry args={[0.022, 0.022, 1.3, 8]} />
        <meshStandardMaterial color="#202326" roughness={0.6} />
      </mesh>
      <mesh position={[0, 0.42, 0]} castShadow>
        <cylinderGeometry args={[0.13, 0.15, 0.36, 24]} />
        <meshStandardMaterial color="#2b2f33" roughness={0.45} />
      </mesh>
      <mesh position={[0, 0.2, 0]}>
        <cylinderGeometry args={[0.12, 0.12, 0.12, 24]} />
        <meshStandardMaterial color="#b9b2a2" metalness={0.6} roughness={0.35} />
      </mesh>
      <mesh position={[0, -0.12, 0]}>
        <sphereGeometry args={[0.32, 40, 28]} />
        <meshStandardMaterial
          color={lit ? '#fff3d6' : '#d5d9dd'}
          emissive={lit ? '#ffd27a' : '#000000'}
          emissiveIntensity={lit ? 2.4 : 0}
          roughness={0.15}
          transparent={!lit}
          opacity={lit ? 1 : 0.55}
        />
      </mesh>
      {lit && <pointLight position={[0, -0.12, 0.2]} color="#ffd9a0" intensity={7} distance={7} decay={2} />}
    </group>
  )
}

type FrontSwitchProps = {
  traveler: Traveler
  lit: boolean
  onToggle: () => void
  onHover: (hovered: boolean) => void
}

export function FrontSwitch({ traveler, lit, onToggle, onHover }: FrontSwitchProps) {
  return (
    <group>
      <FrontPlate />
      <SwitchMechanism traveler={traveler} onToggle={onToggle} onHover={onHover} />
      <Lamp lit={lit} />
    </group>
  )
}

export function RearSwitch({ open }: { open: readonly Terminal[] }) {
  return (
    <RearPlate>
      <SwitchMechanism open={open} />
    </RearPlate>
  )
}
