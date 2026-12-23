import { useRef, useMemo, useState } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { OrbitControls, PerspectiveCamera, Html, Stars } from '@react-three/drei';
import * as THREE from 'three';
import type { FactionId, GameState, HexCoord, MapZone } from '../types/game';
import { ArcticOcean, Aurora, IceChunks } from '../app/map3d/Surroundings';
import { MilitaryUnit } from '../app/map3d/UnitModel';
import { FACTIONS } from '../data/factions';
import type { UnitType } from '../game/military';
import { neighborsOf } from '../game/adjacency';
import { FACTION_VISUALS, factionColor } from '../ui/factionVisuals';

interface ArcticMap3DProps {
  gameState: GameState;
  selectedZone: string | null;
  onZoneSelect: (zoneId: string | null) => void;
}

/** Same hex layout and colours as the flat map, so a zone is where the player expects it. */
const HEX = 0.46;
const LABEL_FONT = '700 12px/1 var(--font-mono)';

const zonePosition = ({ q, r }: HexCoord): [number, number, number] => [
  HEX * 1.5 * q,
  0,
  HEX * Math.sqrt(3) * (r + q / 2),
];

const colorOf = (owner: FactionId | null): string => (owner ? factionColor(owner) : '#4b647d');

/** Same rule as the flat map: you see your own zones, their neighbours, and wherever you have a unit. */
const isInSight = (game: GameState, zoneId: string): boolean => {
  const me = game.playerFaction;
  return (
    game.zones[zoneId]?.controller === me ||
    neighborsOf(zoneId).some(id => game.zones[id]?.controller === me) ||
    game.militaryUnits.some(u => u.owner === me && u.location === zoneId && u.status !== 'destroyed')
  );
};

// Ice Hex component - represents a zone
interface IceHexProps {
  zone: MapZone;
  position: [number, number, number];
  isSelected: boolean;
  isPlayerZone: boolean;
  inSight: boolean;
  onClick: () => void;
  iceExtent: number;
}

const IceHex: React.FC<IceHexProps> = ({ zone, position, isSelected, isPlayerZone, inSight, onClick, iceExtent }) => {
  const meshRef = useRef<THREE.Mesh>(null);
  const [hovered, setHovered] = useState(false);

  const color = colorOf(zone.controller);

  // Calculate ice height based on ice extent and zone's iceMonths
  const iceHeight = 0.1 + (zone.iceMonths / 12) * (iceExtent / 100) * 0.3;

  // Animate hover/selection
  useFrame(() => {
    if (meshRef.current) {
      const targetY = position[1] + (hovered ? 0.1 : 0) + (isSelected ? 0.15 : 0);
      meshRef.current.position.y = THREE.MathUtils.lerp(meshRef.current.position.y, targetY, 0.1);
    }
  });

  return (
    <group position={position}>
      {/* Ice/Land hex */}
      <mesh
        ref={meshRef}
        onClick={(e) => { e.stopPropagation(); onClick(); }}
        onPointerOver={() => setHovered(true)}
        onPointerOut={() => setHovered(false)}
        rotation={[0, Math.PI / 6, 0]}
      >
        <cylinderGeometry args={[0.42, 0.45, iceHeight, 6]} />
        <meshStandardMaterial
          color={color}
          emissive={isSelected || isPlayerZone ? color : '#000000'}
          emissiveIntensity={isSelected ? 0.5 : (isPlayerZone ? 0.2 : 0)}
          metalness={0.1}
          roughness={0.8}
          transparent
          opacity={hovered ? 1 : 0.9}
        />
      </mesh>

      {/* Selection ring */}
      {isSelected && (
        <mesh position={[0, iceHeight + 0.05, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[0.4, 0.45, 6]} />
          <meshBasicMaterial color="#ffffff" transparent opacity={0.8} />
        </mesh>
      )}

      {zone.controller && (
        <Html position={[0, iceHeight + 0.2, 0]} center style={{ pointerEvents: 'none' }}>
          <div style={{ font: LABEL_FONT, color: '#060d18', background: color, padding: '3px 5px', borderRadius: '3px' }}>
            {FACTION_VISUALS[zone.controller].code}
          </div>
        </Html>
      )}

      {/* Zone label on hover */}
      {hovered && (
        <Html position={[0, 0.6, 0]} center style={{ pointerEvents: 'none' }}>
          <div style={{
            background: 'rgba(0,0,0,0.9)',
            color: '#fff',
            padding: '6px 10px',
            borderRadius: '6px',
            fontSize: '12px',
            whiteSpace: 'nowrap',
            border: `2px solid ${color}`,
            boxShadow: '0 4px 12px rgba(0,0,0,0.5)',
          }}>
            <strong>{zone.name}</strong>
            <div style={{ color: '#9fb3cc' }}>
              {zone.controller ? FACTIONS[zone.controller].shortName : 'Unclaimed'}
            </div>
            {zone.resources.oil > 0 && <div>Oil {zone.resources.oil}</div>}
            {zone.resources.gas > 0 && <div>Gas {zone.resources.gas}</div>}
          </div>
        </Html>
      )}

      {/* Military presence indicator */}
      {inSight && zone.militaryPresence && Object.values(zone.militaryPresence).some((v: number | undefined) => v && v > 0) && (
        <mesh position={[0, iceHeight + 0.1, 0]}>
          <boxGeometry args={[0.08, 0.15, 0.08]} />
          <meshStandardMaterial color="#ff0000" emissive="#ff0000" emissiveIntensity={0.3} />
        </mesh>
      )}
    </group>
  );
};

// Main 3D scene
const ArcticScene: React.FC<{
  gameState: GameState;
  selectedZone: string | null;
  onZoneSelect: (zoneId: string | null) => void;
}> = ({ gameState, selectedZone, onZoneSelect }) => {

  const zonePositions = useMemo(
    () => Object.fromEntries(Object.entries(gameState.zones).map(([id, zone]) => [id, zonePosition(zone.hex)])),
    [gameState.zones],
  );

  // Get military units by zone
  const unitsByZone = useMemo(() => {
    const byZone: Record<string, GameState['militaryUnits']> = {};
    for (const unit of gameState.militaryUnits) {
      if (unit.status !== 'destroyed' && unit.location) {
        if (!byZone[unit.location]) {
          byZone[unit.location] = [];
        }
        byZone[unit.location].push(unit);
      }
    }
    return byZone;
  }, [gameState.militaryUnits]);

  return (
    <>
      <hemisphereLight args={['#dcefff', '#16324a', 1.5]} />
      <directionalLight position={[5, 10, 5]} intensity={1.7} castShadow />

      {/* Same way up as the flat map. The polar limits keep the player above the ice. */}
      <PerspectiveCamera makeDefault fov={45} position={[0, 5.4, 4.6]} />
      <OrbitControls
        minDistance={2}
        maxDistance={13}
        maxPolarAngle={Math.PI / 2.2}
        minPolarAngle={Math.PI / 12}
      />

      {/* Arctic ocean */}
      <ArcticOcean />

      {/* Floating ice chunks */}
      <IceChunks />

      {/* Aurora Borealis */}
      <Aurora />

      {/* North Pole marker */}
      <group position={[0, 0.3, 0]}>
        <mesh>
          <cylinderGeometry args={[0.02, 0.02, 0.6, 8]} />
          <meshStandardMaterial color="#ff0000" metalness={0.8} />
        </mesh>
        <mesh position={[0, 0.35, 0]}>
          <sphereGeometry args={[0.05, 16, 16]} />
          <meshStandardMaterial color="#ffffff" emissive="#ffffff" emissiveIntensity={0.5} />
        </mesh>
        <Html position={[0, 0.5, 0]} center>
          <div style={{
            fontSize: '10px',
            fontWeight: 'bold',
            color: '#fff',
            background: 'rgba(255,0,0,0.8)',
            padding: '2px 6px',
            borderRadius: '3px',
            whiteSpace: 'nowrap',
          }}>
            NORTH POLE
          </div>
        </Html>
      </group>

      {/* Stars in background */}
      <Stars radius={100} depth={50} count={3000} factor={4} saturation={0} fade speed={1} />

      {/* Ice hexes for each zone */}
      {Object.entries(gameState.zones).map(([zoneId, zone]) => {
        const position = zonePositions[zoneId] || [0, 0, 0];
        const isSelected = selectedZone === zoneId;
        const isPlayerZone = zone.controller === gameState.playerFaction;

        return (
          <IceHex
            key={zoneId}
            zone={zone}
            position={position}
            isSelected={isSelected}
            isPlayerZone={isPlayerZone}
            inSight={isInSight(gameState, zoneId)}
            onClick={() => onZoneSelect(isSelected ? null : zoneId)}
            iceExtent={gameState.globalIceExtent}
          />
        );
      })}

      {/* Military units */}
      {Object.entries(unitsByZone).map(([zoneId, units]) => {
        const basePosition = zonePositions[zoneId];
        if (!basePosition || !isInSight(gameState, zoneId)) return null;

        return units.map((unit, idx) => {
          // Offset units slightly so they don't overlap
          const angle = (idx / units.length) * Math.PI * 2;
          const position: [number, number, number] = [
            basePosition[0] + Math.cos(angle) * 0.2,
            basePosition[1] + (unit.type === 'aircraft' ? 0.55 : unit.type === 'submarine' ? 0.22 : 0.3),
            basePosition[2] + Math.sin(angle) * 0.2,
          ];

          return (
            <MilitaryUnit
              key={unit.id}
              type={unit.type as UnitType}
              position={position}
              owner={unit.owner as FactionId}
            />
          );
        });
      })}

      {/* Fog for atmosphere */}
      <fog attach="fog" args={['#0a1c30', 10, 24]} />
    </>
  );
};

// Main component with Canvas
export const ArcticMap3D: React.FC<ArcticMap3DProps> = ({ gameState, selectedZone, onZoneSelect }) => (
  <Canvas shadows style={{ width: '100%', height: '100%' }}>
    <ArcticScene gameState={gameState} selectedZone={selectedZone} onZoneSelect={onZoneSelect} />
  </Canvas>
);

export default ArcticMap3D;
