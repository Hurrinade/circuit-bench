import { Fragment } from 'react'
import { CatmullRomCurve3, Vector3 } from 'three'
import { diameter, type Cable } from './cables'
import { channelPath } from './cuts'
import { distance, type Point, type Wall } from './model'
import type { Face } from './mounts'

export type Pull = { traced: Point[]; section: Cable['section']; progress: number }

/** In wall coordinates. A jacket sits just below the plaster on its channel's face. */
export function CableMeshes({ wall }: { wall: Wall }) {
  return wall.channels?.map(channel => {
    if (!channel.cable) return null
    const route = channelPath(wall, channel)
    if (!route) return null
    const radius = diameter[channel.cable.section] / 2
    return <group key={channel.id} position-z={route.face * (wall.thickness / 2 - radius)}>
      <Jacket points={route.points} radius={radius} />
    </group>
  })
}

export function Jacket({ points, radius }: { points: Point[]; radius: number }) {
  return points.slice(1).map((b, i) => {
    const a = points[i]
    const length = distance(a, b)
    if (!length) return null
    return <Fragment key={i}>
      <mesh position={[(a.x + b.x)/2, (a.y + b.y)/2, 0]} rotation-z={a.x === b.x ? 0 : Math.PI/2}>
        <cylinderGeometry args={[radius, radius, length, 12]} />
        <meshStandardMaterial color="#e7e4dc" />
      </mesh>
      <mesh position={[b.x, b.y, 0]}>
        <sphereGeometry args={[radius, 12, 8]} />
        <meshStandardMaterial color="#e7e4dc" />
      </mesh>
    </Fragment>
  })
}

/** Only turns when the cable advances. The loose lead curves into the first recess. */
export function Reel({ pull, wall, face }: { pull: Pull; wall: Wall; face: Face }) {
  const { traced, section, progress } = pull
  const start = traced[0]
  if (!start) return null
  const radius = diameter[section]/2
  const length = distance(wall.a, wall.b)
  const x = start.x < length / 2 ? Math.min(0.35, length/2) : Math.max(length/2, length - 0.35)
  const z = face * wall.thickness / 2
  const lead = new CatmullRomCurve3([
    new Vector3(x, 0.36, z + face*0.36),
    new Vector3(x + (start.x - x)*0.45, start.y*0.5 + 0.25, z + face*0.29),
    new Vector3(start.x, start.y, z + face*0.08),
    new Vector3(start.x, start.y, z),
  ])
  return <>
    <mesh>
      <tubeGeometry args={[lead, 24, radius, 10]} />
      <meshStandardMaterial color="#e7e4dc" />
    </mesh>
    <group position-z={z}><Jacket points={traced} radius={radius} /></group>
    <group position={[x,0.22,z + face*0.36]} rotation={[0.2, face === 1 ? -0.5 : Math.PI + 0.5, 0]}>
      <group rotation-z={progress / 0.16}>
        <mesh rotation-x={Math.PI/2}>
          <cylinderGeometry args={[0.16,0.16,0.23,40]} />
          <meshStandardMaterial color="#b4afa5" />
        </mesh>
        {Array.from({ length: 14 }, (_, i) => <mesh key={i} position-z={(i-6.5)*0.016}>
          <torusGeometry args={[0.16,0.008,8,36]} />
          <meshStandardMaterial color="#e7e4dc" />
        </mesh>)}
        {[-1,1].map(side => <group key={side} position-z={side * 0.126}>
          <mesh rotation-x={Math.PI/2}>
            <cylinderGeometry args={[0.2,0.2,0.024,40]} />
            <meshStandardMaterial color="#303641" />
          </mesh>
          <mesh position-z={side*0.012}>
            <torusGeometry args={[0.058,0.009,8,30]} />
            <meshStandardMaterial color="#b4afa5" />
          </mesh>
          {Array.from({ length: 6 }, (_, i) => <group key={i} rotation-z={i*Math.PI/3}>
            <mesh position={[0,0.12,side*0.012]}>
              <boxGeometry args={[0.024,0.09,0.012]} />
              <meshStandardMaterial color="#101215" />
            </mesh>
          </group>)}
        </group>)}
      </group>
    </group>
  </>
}
