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

export function FrontOutlet() {
  return (
    <group>
      <FrontPlate />
      <MosaicMechanism />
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
