/**
 * Showroom lighting: soft studio reflections + a warm key light with shadows,
 * a floor and a back wall so the wardrobe sits in a believable room.
 *
 * The reflection environment is built from simple light panels (Lightformers)
 * instead of downloading an HDR file, so it works offline too.
 */
import { useEffect } from 'react';
import * as THREE from 'three';
import { useThree } from '@react-three/fiber';
import { ContactShadows, Environment, Lightformer } from '@react-three/drei';

interface Props {
  /** Wardrobe size in metres, used to size the floor and shadow camera. */
  width: number;
  height: number;
  depth: number;
  /** Leave out the plain floor and back wall (the kitchen draws its own room). */
  bare?: boolean;
  /** Evening view: daylight turned down so the room's own lights show. */
  evening?: boolean;
  /** SketchUp-style drawing: flat, even light, fewer reflections. */
  sketch?: boolean;
}

export function StudioLighting({ width, height, depth, bare = false, evening = false, sketch = false }: Props) {
  const span = Math.max(width, height, depth) * 1.6 + 1;
  const k = evening ? 0.28 : 1;
  const scene = useThree((s) => s.scene);
  useEffect(() => {
    // Reflections are part of the "daylight"; dim them too.
    (scene as THREE.Scene & { environmentIntensity: number }).environmentIntensity = evening ? 0.25 : sketch ? 0.55 : 1;
  }, [scene, evening, sketch]);
  return (
    <>
      <ambientLight intensity={(sketch ? 0.75 : 0.25) * k} />
      <hemisphereLight args={['#fff8ef', '#bba98f', (sketch ? 0.7 : 0.45) * k]} />
      {/* Warm key light from front-left, casting shadows */}
      <directionalLight
        position={[-width * 0.8 - 1, height * 1.4 + 1, 3.5]}
        intensity={(sketch ? 1.2 : 1.6) * k}
        color="#fff1df"
        castShadow
        shadow-mapSize={[4096, 4096]}
        shadow-radius={6}
        shadow-bias={-0.0004}
        shadow-normalBias={0.02}
        shadow-camera-left={-span}
        shadow-camera-right={span}
        shadow-camera-top={span}
        shadow-camera-bottom={-span}
        shadow-camera-near={0.5}
        shadow-camera-far={20}
      />
      {/* Light bounced up from the floor: lights ceilings and the undersides of boxes */}
      {bare && <directionalLight position={[0.4, -4, 2.5]} intensity={(sketch ? 0.5 : 0.55) * (evening ? 0.4 : 1)} color="#f6eadb" />}
      {/* Cool fill light from the right */}
      <directionalLight position={[width + 2, height, 2]} intensity={(sketch ? 0.7 : 0.45) * k} color="#e8eef5" />

      {/* Soft reflections (no internet needed) */}
      <Environment resolution={256} frames={1}>
        <Lightformer form="rect" intensity={2.2} color="#fff6ea" position={[0, 4, 4]} scale={[8, 3, 1]} />
        <Lightformer form="rect" intensity={1.2} color="#ffffff" position={[-5, 2, 1]} rotation-y={Math.PI / 2} scale={[6, 3, 1]} />
        <Lightformer form="rect" intensity={1} color="#f1e6d6" position={[5, 2, 1]} rotation-y={-Math.PI / 2} scale={[6, 3, 1]} />
        <Lightformer form="circle" intensity={3} color="#ffffff" position={[0, 6, 0]} rotation-x={Math.PI / 2} scale={3} />
        {/* Ring of soft panels: gives laminates and steel natural-looking reflections */}
        <Lightformer form="rect" intensity={0.8} color="#fde9cf" position={[0, 1.5, -6]} scale={[10, 2, 1]} />
        <Lightformer form="ring" intensity={1.5} color="#ffffff" position={[3, 5, 3]} scale={2} />
      </Environment>

      {/* Warm window light from above / behind the camera */}
      <spotLight position={[width * 0.2, height + 2.5, depth + 3]} angle={0.6} penumbra={1} intensity={(sketch ? 8 : 18) * k} distance={14} color="#fff4e4" />

      {!bare && (
        <>
      {/* Floor */}
      <mesh rotation-x={-Math.PI / 2} position={[0, 0, 0]} receiveShadow>
        <planeGeometry args={[40, 40]} />
        <meshStandardMaterial color="#ece6dc" roughness={0.92} />
      </mesh>
      {/* Back wall */}
      <mesh position={[0, 4, -depth / 2 - 0.02]} receiveShadow>
        <planeGeometry args={[40, 8]} />
        <meshStandardMaterial color="#f5f1ea" roughness={1} />
      </mesh>
        </>
      )}
      {/* Soft contact shadow under the unit */}
      <ContactShadows position={[0, 0.002, 0]} opacity={0.45} scale={span * 2} blur={2.4} far={1.5} resolution={512} color="#3a2f25" />
    </>
  );
}
