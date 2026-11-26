import { useLoader } from '@react-three/fiber'
import { Mesh } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { FrontPlate, RearPlate, white } from '../bench/MosaicPlate'

// Legrand Mosaic 077213, tessellated from the STEP model linked on the manufacturer's product page.
const modelUrl = `${import.meta.env.BASE_URL}models/mosaic-077213.glb`

function MosaicMechanism() {
  const { scene } = useLoader(GLTFLoader, modelUrl)

  return (
    <group dispose={null}>
      {scene.children.filter((part) => part instanceof Mesh).map((part) => (
        <mesh key={part.name} geometry={part.geometry} material={part.material} castShadow receiveShadow>
          {part.name === 'socket-face' && (
            <meshStandardMaterial color={white} vertexColors roughness={0.31} metalness={0.02} />
          )}
        </mesh>
      ))}
    </group>
  )
}

export function FrontOutlet({ tested }: { tested: boolean }) {
  return (
    <group>
      <FrontPlate />
      <MosaicMechanism />
      {tested && <VirtualTester />}
    </group>
  )
}

function VirtualTester() {
  return (
    <group position={[0, -0.08, 0.43]} rotation={[0, 0, -0.07]}>
      <mesh rotation={[Math.PI / 2, 0, 0]} castShadow>
        <cylinderGeometry args={[0.68, 0.77, 0.48, 48]} />
        <meshStandardMaterial color="#3a494f" roughness={0.48} />
      </mesh>
      <mesh position={[0, 0, 0.25]}>
        <circleGeometry args={[0.64, 48]} /><meshStandardMaterial color="#132329" roughness={0.54} />
      </mesh>
      {[-0.25, 0, 0.25].map((x) => (
        <group key={x} position={[x, 0, 0.255]}>
          <mesh><circleGeometry args={[0.093, 28]} /><meshStandardMaterial color="#27473f" /></mesh>
          <mesh position={[0, 0, 0.004]}><circleGeometry args={[0.061, 28]} /><meshBasicMaterial color="#9ff4bd" /></mesh>
        </group>
      ))}
    </group>
  )
}

export function RearOutlet() {
  return (
    <RearPlate>
      <MosaicMechanism />
    </RearPlate>
  )
}
