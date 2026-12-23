import { useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { isCalm } from './calm';

// Arctic water/ocean with animated waves
export const ArcticOcean: React.FC = () => {
  const meshRef = useRef<THREE.Mesh>(null);
  const geometryRef = useRef<THREE.PlaneGeometry>(null);

  useFrame(({ clock }) => {
    if (isCalm()) return;
    if (geometryRef.current) {
      const positions = geometryRef.current.attributes.position;
      const time = clock.elapsedTime;

      for (let i = 0; i < positions.count; i++) {
        const x = positions.getX(i);
        const y = positions.getY(i);
        // Create gentle wave motion
        const wave1 = Math.sin(x * 0.5 + time * 0.5) * 0.03;
        const wave2 = Math.sin(y * 0.3 + time * 0.3) * 0.02;
        const wave3 = Math.sin((x + y) * 0.2 + time * 0.7) * 0.015;
        positions.setZ(i, wave1 + wave2 + wave3);
      }
      positions.needsUpdate = true;
    }
  });

  return (
    <mesh ref={meshRef} rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.15, 0]}>
      <planeGeometry ref={geometryRef} args={[25, 25, 48, 48]} />
      <meshStandardMaterial
        color="#1a4a6c"
        metalness={0.4}
        roughness={0.6}
        transparent
        opacity={0.95}
      />
    </mesh>
  );
};

// Aurora Borealis effect
export const Aurora: React.FC = () => {
  const groupRef = useRef<THREE.Group>(null);
  const [particles] = useState(() => {
    // Create aurora particle positions
    const positions: [number, number, number][] = [];
    for (let i = 0; i < 50; i++) {
      const angle = (i / 50) * Math.PI * 2;
      const radius = 6 + Math.random() * 2;
      positions.push([
        Math.cos(angle) * radius,
        3 + Math.random() * 2,
        Math.sin(angle) * radius,
      ]);
    }
    return positions;
  });

  useFrame(({ clock }) => {
    if (isCalm()) return;
    if (groupRef.current) {
      groupRef.current.rotation.y = clock.elapsedTime * 0.02;
      // Animate children
      groupRef.current.children.forEach((child, i) => {
        if (child instanceof THREE.Mesh) {
          const phase = i * 0.3;
          child.position.y = 3 + Math.sin(clock.elapsedTime * 0.5 + phase) * 0.5;
          child.scale.y = 1 + Math.sin(clock.elapsedTime * 0.8 + phase) * 0.3;
          const material = child.material as THREE.MeshBasicMaterial;
          material.opacity = 0.2 + Math.sin(clock.elapsedTime * 0.3 + phase) * 0.15;
        }
      });
    }
  });

  return (
    <group ref={groupRef}>
      {particles.map((pos, i) => (
        <mesh key={i} position={pos}>
          <planeGeometry args={[0.3, 2]} />
          <meshBasicMaterial
            color={i % 3 === 0 ? '#00ff88' : i % 3 === 1 ? '#00ffcc' : '#88ffaa'}
            transparent
            opacity={0.25}
            side={THREE.DoubleSide}
          />
        </mesh>
      ))}
    </group>
  );
};

// Floating ice chunks in the ocean
export const IceChunks: React.FC = () => {
  const groupRef = useRef<THREE.Group>(null);
  const [chunks] = useState(() => {
    const positions: { pos: [number, number, number]; scale: number; speed: number }[] = [];
    for (let i = 0; i < 20; i++) {
      const angle = Math.random() * Math.PI * 2;
      const radius = 4 + Math.random() * 4;
      positions.push({
        pos: [
          Math.cos(angle) * radius,
          -0.05,
          Math.sin(angle) * radius,
        ],
        scale: 0.05 + Math.random() * 0.1,
        speed: 0.3 + Math.random() * 0.5,
      });
    }
    return positions;
  });

  useFrame(({ clock }) => {
    if (isCalm()) return;
    if (groupRef.current) {
      groupRef.current.children.forEach((child, i) => {
        if (child instanceof THREE.Mesh) {
          const chunk = chunks[i];
          // Gentle bobbing motion
          child.position.y = -0.05 + Math.sin(clock.elapsedTime * chunk.speed) * 0.02;
          child.rotation.y = clock.elapsedTime * 0.1 * chunk.speed;
        }
      });
    }
  });

  return (
    <group ref={groupRef}>
      {chunks.map((chunk, i) => (
        <mesh key={i} position={chunk.pos} scale={chunk.scale}>
          <icosahedronGeometry args={[1, 0]} />
          <meshStandardMaterial
            color="#e0f0ff"
            roughness={0.3}
            metalness={0.1}
            transparent
            opacity={0.9}
          />
        </mesh>
      ))}
    </group>
  );
};
