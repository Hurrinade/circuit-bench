import { CatmullRomCurve3, Vector3 } from 'three'
import { white } from '../bench/MosaicPlate'
import { lampPoles } from './lesson'

const blockColor = '#efeee8'
const steel = '#a4a9ac'
// The luminaire's own flex runs from the top of the block into the canopy.
const flex = new CatmullRomCurve3([new Vector3(0, 0.5, 0.2), new Vector3(0, 0.95, 0), new Vector3(0, 1.15, -0.72)])

/**
 * Ceiling canopy of the virtual lamp seen from below, with its 3-pole screw terminal block.
 * Generic hardware: the entries and screws line up with `lampTerminal` in lesson.ts.
 */
export function LampBlock() {
  return (
    <group>
      <mesh position={[0, 0.35, -0.85]} rotation={[Math.PI / 2, 0, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[1.75, 1.75, 0.16, 64]} />
        <meshStandardMaterial color={white} roughness={0.4} />
      </mesh>
      <mesh position={[0, 0.35, -0.74]} castShadow receiveShadow>
        <boxGeometry args={[2.9, 0.3, 0.06]} />
        <meshStandardMaterial color={steel} metalness={0.45} roughness={0.46} />
      </mesh>
      <mesh castShadow>
        <tubeGeometry args={[flex, 16, 0.07, 10, false]} />
        <meshStandardMaterial color="#f4f3ef" roughness={0.5} />
      </mesh>
      <mesh position={[0, 0.15, 0.25]} castShadow receiveShadow>
        <boxGeometry args={[2.1, 0.8, 0.6]} />
        <meshStandardMaterial color={blockColor} roughness={0.5} />
      </mesh>
      {[-0.31, 0.31].map((x) => (
        <mesh key={x} position={[x, 0.15, 0.26]} castShadow>
          <boxGeometry args={[0.05, 0.86, 0.66]} />
          <meshStandardMaterial color={blockColor} roughness={0.5} />
        </mesh>
      ))}
      {Object.values(lampPoles).map((x) => (
        <group key={x}>
          <group position={[x, 0.2, 0.56]} rotation={[Math.PI / 2, 0, 0]}>
            <mesh castShadow>
              <cylinderGeometry args={[0.12, 0.12, 0.06, 24]} />
              <meshStandardMaterial color={steel} metalness={0.55} roughness={0.32} />
            </mesh>
            <mesh position={[0, 0.032, 0]}>
              <boxGeometry args={[0.17, 0.01, 0.028]} />
              <meshStandardMaterial color="#30353a" />
            </mesh>
          </group>
          {[-0.13, 0.13].map((offset) => (
            <mesh key={offset} position={[x + offset, -0.252, 0.42]} rotation={[Math.PI / 2, 0, 0]}>
              <circleGeometry args={[0.075, 20]} />
              <meshStandardMaterial color="#1d2023" roughness={0.8} />
            </mesh>
          ))}
        </group>
      ))}
    </group>
  )
}
