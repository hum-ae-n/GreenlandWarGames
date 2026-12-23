import { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Float } from '@react-three/drei';
import * as THREE from 'three';
import type { FactionId } from '../../types/game';
import type { UnitType } from '../../game/military';
import { factionColor } from '../../ui/factionVisuals';
import { isCalm } from './calm';

// Military unit models
interface MilitaryUnitProps {
  type: UnitType;
  position: [number, number, number];
  owner: FactionId;
}

export const MilitaryUnit: React.FC<MilitaryUnitProps> = ({ type, position, owner }) => {
  const meshRef = useRef<THREE.Group>(null);
  const color = factionColor(owner);

  // Animate the unit
  useFrame(({ clock }) => {
    if (isCalm()) return;
    if (meshRef.current) {
      if (type === 'submarine') {
        // Submarines bob slowly
        meshRef.current.position.y = position[1] + Math.sin(clock.elapsedTime * 0.5) * 0.02;
      } else if (type === 'surface_fleet' || type === 'icebreaker_combat') {
        // Ships rock gently
        meshRef.current.rotation.z = Math.sin(clock.elapsedTime * 0.8) * 0.05;
        meshRef.current.position.y = position[1] + Math.sin(clock.elapsedTime * 0.3) * 0.01;
      } else if (type === 'aircraft') {
        // Aircraft circle
        const angle = clock.elapsedTime * 0.5;
        meshRef.current.position.x = position[0] + Math.cos(angle) * 0.2;
        meshRef.current.position.z = position[2] + Math.sin(angle) * 0.2;
        meshRef.current.rotation.y = angle + Math.PI / 2;
      }
    }
  });

  // Different models for different unit types
  const renderUnitModel = () => {
    switch (type) {
      case 'submarine':
        return (
          <Float speed={1} floatIntensity={0.5}>
            <mesh>
              <capsuleGeometry args={[0.03, 0.15, 8, 16]} />
              <meshStandardMaterial color={color} metalness={0.8} roughness={0.2} />
            </mesh>
            {/* Conning tower */}
            <mesh position={[0, 0.04, 0]}>
              <boxGeometry args={[0.02, 0.03, 0.04]} />
              <meshStandardMaterial color={color} metalness={0.8} roughness={0.2} />
            </mesh>
          </Float>
        );

      case 'surface_fleet':
        return (
          <group>
            {/* Hull */}
            <mesh>
              <boxGeometry args={[0.12, 0.03, 0.25]} />
              <meshStandardMaterial color={color} metalness={0.6} roughness={0.4} />
            </mesh>
            {/* Flight deck */}
            <mesh position={[0, 0.02, 0]}>
              <boxGeometry args={[0.1, 0.01, 0.22]} />
              <meshStandardMaterial color="#333" metalness={0.3} roughness={0.6} />
            </mesh>
            {/* Island */}
            <mesh position={[0.04, 0.04, 0]}>
              <boxGeometry args={[0.03, 0.04, 0.05]} />
              <meshStandardMaterial color={color} metalness={0.6} roughness={0.4} />
            </mesh>
          </group>
        );

      case 'icebreaker_combat':
        return (
          <group>
            {/* Hull - thicker */}
            <mesh>
              <boxGeometry args={[0.06, 0.03, 0.15]} />
              <meshStandardMaterial color={color} metalness={0.5} roughness={0.5} />
            </mesh>
            {/* Bow - reinforced */}
            <mesh position={[0, 0, 0.08]} rotation={[0.3, 0, 0]}>
              <boxGeometry args={[0.05, 0.04, 0.04]} />
              <meshStandardMaterial color="#ff6600" metalness={0.5} roughness={0.5} />
            </mesh>
          </group>
        );

      case 'aircraft':
        return (
          <Float speed={2} floatIntensity={1}>
            <mesh rotation={[0, 0, Math.PI / 6]}>
              <coneGeometry args={[0.02, 0.06, 3]} />
              <meshStandardMaterial color={color} metalness={0.7} roughness={0.3} />
            </mesh>
          </Float>
        );

      case 'missile_battery':
        return (
          <group>
            {/* Base platform */}
            <mesh>
              <cylinderGeometry args={[0.05, 0.06, 0.02, 8]} />
              <meshStandardMaterial color={color} metalness={0.4} roughness={0.6} />
            </mesh>
            {/* Tower/radar */}
            <mesh position={[0, 0.04, 0]}>
              <cylinderGeometry args={[0.01, 0.02, 0.06, 8]} />
              <meshStandardMaterial color={color} metalness={0.6} roughness={0.4} />
            </mesh>
            {/* Radar dish */}
            <mesh position={[0, 0.07, 0.02]} rotation={[Math.PI / 4, 0, 0]}>
              <circleGeometry args={[0.02, 8]} />
              <meshStandardMaterial color="#fff" metalness={0.8} roughness={0.2} side={THREE.DoubleSide} />
            </mesh>
          </group>
        );

      case 'ground_forces':
        return (
          <group>
            <mesh>
              <boxGeometry args={[0.12, 0.05, 0.17]} />
              <meshStandardMaterial color={color} metalness={0.3} roughness={0.7} />
            </mesh>
            <mesh position={[0, 0.045, 0]}>
              <boxGeometry args={[0.07, 0.04, 0.08]} />
              <meshStandardMaterial color={color} metalness={0.3} roughness={0.7} />
            </mesh>
            <mesh position={[0, 0.05, 0.09]} rotation={[Math.PI / 2, 0, 0]}>
              <cylinderGeometry args={[0.01, 0.01, 0.12, 8]} />
              <meshStandardMaterial color="#22303f" />
            </mesh>
          </group>
        );
    }
  };

  return (
    <group ref={meshRef} position={position} scale={1.7}>
      {renderUnitModel()}
    </group>
  );
};
