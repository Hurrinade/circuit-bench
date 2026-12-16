import { connectorEntries, junctionPositions } from './box'

const lever = '#f08a24'

/**
 * Three-way lever connector (Wago 221-413 style) seen from the cable side.
 * Its entries line up with `connector` in box.ts; the levers lift while a wire is in but not locked.
 */
export function Connector({ x, y, open }: { x: number; y: number; open: boolean }) {
  return (
    <group position={[x, y, 0.45]}>
      <mesh castShadow>
        <boxGeometry args={[1.02, 0.44, 0.5]} />
        <meshStandardMaterial color="#d7dde2" roughness={0.25} transparent opacity={0.72} />
      </mesh>
      {connectorEntries.map((dx) => (
        <group key={dx}>
          <mesh position={[dx, -0.04, 0.252]}>
            <circleGeometry args={[0.07, 20]} />
            <meshStandardMaterial color="#1d2023" roughness={0.8} />
          </mesh>
          {/* Levers hinge at the back edge of the top face. */}
          <group position={[dx, 0.22, -0.2]} rotation={[open ? -0.9 : 0, 0, 0]}>
            <mesh position={[0, 0.03, 0.2]} castShadow>
              <boxGeometry args={[0.22, 0.06, 0.42]} />
              <meshStandardMaterial color={lever} roughness={0.45} />
            </mesh>
          </group>
        </group>
      ))}
    </group>
  )
}

/** A shallow open box with three independent connector groups. */
export function JunctionBox({ open }: { open: string[] }) {
  return (
    <group>
      <mesh position={[0, 0.55, 0.05]} receiveShadow>
        <boxGeometry args={[5.8, 1.9, 0.16]} />
        <meshStandardMaterial color="#343942" />
      </mesh>
      {[-1, 1].map(side => (
        <group key={side}>
          <mesh position={[0, 0.55 + side * 0.95, 0.25]}>
            <boxGeometry args={[6, 0.1, 0.6]} />
            <meshStandardMaterial color="#a7afbc" />
          </mesh>
          <mesh position={[side * 2.95, 0.55, 0.25]}>
            <boxGeometry args={[0.1, 1.9, 0.6]} />
            <meshStandardMaterial color="#a7afbc" />
          </mesh>
        </group>
      ))}
      {Object.entries(junctionPositions).map(([id, x]) => (
        <Connector key={id} x={x} y={0.55} open={open.includes(id)} />
      ))}
    </group>
  )
}
