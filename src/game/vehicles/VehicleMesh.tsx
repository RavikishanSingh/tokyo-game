import React from 'react';
import type { VehicleSpec } from '../../types/game';

interface VehicleMeshProps {
  spec: VehicleSpec;
  headlightsOn: boolean;
  braking: boolean;
  reversing: boolean;
  steerVisual: number;
  wheelSpin: number;
  pitchVisual?: number;
  rollVisual?: number;
  sirenActive?: boolean;
  sirenPhase?: number;
}

export const VehicleMesh: React.FC<VehicleMeshProps> = ({
  spec,
  headlightsOn,
  braking,
  reversing,
  steerVisual,
  wheelSpin,
  pitchVisual = 0,
  rollVisual = 0,
  sirenActive = false,
  sirenPhase = 0,
}) => {
  const { width, height, length, wheelRadius, wheelWidth, wheelBaseHalf, trackHalf } = spec;
  const chassisY = wheelRadius + 0.22;
  const cabinH = height * 0.44;
  const bodyH = height * 0.44;
  const isPolice = !!spec.hasPoliceBar;
  const isBoxy = spec.vehicleClass === 'kei' || spec.vehicleClass === 'suv';
  const redOn = sirenActive && Math.sin(sirenPhase * 12) > 0;
  const blueOn = sirenActive && !redOn;

  const wheelPositions: Array<{ x: number; z: number; front: boolean; key: string }> = [
    { x: -trackHalf, z: wheelBaseHalf, front: true, key: 'fl' },
    { x: trackHalf, z: wheelBaseHalf, front: true, key: 'fr' },
    { x: -trackHalf, z: -wheelBaseHalf, front: false, key: 'rl' },
    { x: trackHalf, z: -wheelBaseHalf, front: false, key: 'rr' },
  ];

  return (
    <group>
      {/* Soft ground ambient occlusion contact shadow plane */}
      <mesh position={[0, 0.03, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[width * 1.18, length * 1.12]} />
        <meshBasicMaterial color="#0d1117" transparent opacity={0.34} depthWrite={false} />
      </mesh>

      {/* Sprung body shell with true automotive clearcoat reflections */}
      <group position={[0, chassisY, 0]} rotation={[pitchVisual, 0, rollVisual]}>
        {/* Lower matte chassis rocker sill */}
        <mesh position={[0, 0.02, 0]}>
          <boxGeometry args={[width - 0.1, 0.12, length * 0.94]} />
          <meshStandardMaterial color="#181b20" roughness={0.85} metalness={0.18} />
        </mesh>

        {/* Main sculpted automotive clearcoat body */}
        <mesh castShadow receiveShadow position={[0, bodyH * 0.42, 0]}>
          <boxGeometry args={[width, bodyH, length]} />
          <meshPhysicalMaterial
            color={spec.primaryColor}
            roughness={0.2}
            metalness={0.62}
            clearcoat={1.0}
            clearcoatRoughness={0.05}
            envMapIntensity={1.55}
          />
        </mesh>

        {/* Police black lower skirt stripe */}
        {isPolice && (
          <mesh position={[0, bodyH * 0.16, 0]}>
            <boxGeometry args={[width + 0.02, bodyH * 0.42, length + 0.02]} />
            <meshPhysicalMaterial color="#0b1120" roughness={0.26} metalness={0.55} clearcoat={0.9} />
          </mesh>
        )}

        {/* Cabin greenhouse tinted automotive glass reflecting the real sky */}
        <mesh castShadow position={[0, bodyH * 0.85 + cabinH * 0.4, isBoxy ? -0.1 : -0.22]}>
          <boxGeometry args={[width * 0.85, cabinH, length * (isBoxy ? 0.66 : 0.46)]} />
          <meshPhysicalMaterial
            color="#101c28"
            roughness={0.04}
            metalness={0.88}
            clearcoat={1.0}
            clearcoatRoughness={0.02}
            envMapIntensity={1.9}
          />
        </mesh>

        {/* Sloped front windshield glass */}
        {!isBoxy && (
          <mesh
            position={[0, bodyH * 0.85 + cabinH * 0.36, length * 0.19]}
            rotation={[-0.68, 0, 0]}
          >
            <boxGeometry args={[width * 0.82, cabinH * 1.15, 0.06]} />
            <meshPhysicalMaterial
              color="#142333"
              roughness={0.04}
              metalness={0.9}
              clearcoat={1.0}
              envMapIntensity={2.0}
            />
          </mesh>
        )}

        {/* Roof paint cap */}
        <mesh position={[0, bodyH * 0.85 + cabinH * 0.85, isBoxy ? -0.1 : -0.22]}>
          <boxGeometry args={[width * 0.82, 0.09, length * (isBoxy ? 0.63 : 0.42)]} />
          <meshPhysicalMaterial
            color={isPolice ? '#f8fafc' : spec.primaryColor}
            roughness={0.18}
            metalness={0.62}
            clearcoat={1.0}
            clearcoatRoughness={0.04}
            envMapIntensity={1.55}
          />
        </mesh>

        {/* Side wing mirrors */}
        {[-width * 0.52, width * 0.52].map((mx, idx) => (
          <mesh key={idx} position={[mx, bodyH * 0.92, wheelBaseHalf * 0.42]}>
            <boxGeometry args={[0.18, 0.11, 0.22]} />
            <meshPhysicalMaterial color={spec.primaryColor} roughness={0.2} clearcoat={1.0} />
          </mesh>
        ))}

        {/* Front radiator grille & intake */}
        <mesh position={[0, bodyH * 0.3, length * 0.503]}>
          <boxGeometry args={[width * 0.52, bodyH * 0.32, 0.04]} />
          <meshStandardMaterial color="#14181f" roughness={0.7} metalness={0.35} />
        </mesh>

        {/* Dual chrome exhaust tips */}
        {[-width * 0.28, width * 0.28].map((ex, idx) => (
          <mesh key={idx} position={[ex, 0.14, -length * 0.51]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.055, 0.055, 0.14, 10]} />
            <meshStandardMaterial color="#d4d8dc" metalness={0.95} roughness={0.12} envMapIntensity={1.8} />
          </mesh>
        ))}

        {/* Right-hand-drive steering wheel inside cabin */}
        <group
          position={[-width * 0.22, bodyH * 0.92, wheelBaseHalf * 0.36]}
          rotation={[0.45, 0, -steerVisual * 2.2]}
        >
          <mesh>
            <torusGeometry args={[0.16, 0.024, 6, 16]} />
            <meshStandardMaterial color="#1f2937" roughness={0.75} />
          </mesh>
        </group>

        {/* Rear GT Spoiler */}
        {spec.hasSpoiler && (
          <group position={[0, bodyH * 0.95, -length * 0.46]}>
            <mesh position={[-width * 0.34, 0.22, 0]}>
              <boxGeometry args={[0.08, 0.42, 0.2]} />
              <meshStandardMaterial color="#0f172a" roughness={0.4} />
            </mesh>
            <mesh position={[width * 0.34, 0.22, 0]}>
              <boxGeometry args={[0.08, 0.42, 0.2]} />
              <meshStandardMaterial color="#0f172a" roughness={0.4} />
            </mesh>
            <mesh position={[0, 0.42, -0.05]} castShadow>
              <boxGeometry args={[width * 0.94, 0.06, 0.34]} />
              <meshPhysicalMaterial color="#11161d" roughness={0.2} metalness={0.72} clearcoat={1.0} />
            </mesh>
          </group>
        )}

        {/* Japanese Taxi Roof Sign */}
        {spec.hasTaxiSign && (
          <mesh position={[0, bodyH * 0.85 + cabinH * 0.95 + 0.12, -0.15]}>
            <boxGeometry args={[0.62, 0.2, 0.26]} />
            <meshStandardMaterial color="#fde047" roughness={0.35} />
          </mesh>
        )}

        {/* Police Lightbar */}
        {spec.hasPoliceBar && (
          <group position={[0, bodyH * 0.85 + cabinH * 0.96 + 0.12, -0.15]}>
            <mesh position={[-0.32, 0, 0]}>
              <boxGeometry args={[0.48, 0.16, 0.24]} />
              <meshBasicMaterial color={redOn ? '#ff2052' : '#7a1020'} />
            </mesh>
            <mesh position={[0.32, 0, 0]}>
              <boxGeometry args={[0.48, 0.16, 0.24]} />
              <meshBasicMaterial color={blueOn ? '#00a8ff' : '#143862'} />
            </mesh>
          </group>
        )}

        {/* Front Headlights */}
        <mesh position={[-width * 0.34, bodyH * 0.56, length * 0.502]}>
          <boxGeometry args={[0.38, 0.14, 0.06]} />
          <meshStandardMaterial
            color={headlightsOn ? '#f8fcff' : '#dce4ed'}
            emissive={headlightsOn ? '#ffffff' : '#000000'}
            emissiveIntensity={headlightsOn ? 1.5 : 0}
            roughness={0.1}
            metalness={0.3}
          />
        </mesh>
        <mesh position={[width * 0.34, bodyH * 0.56, length * 0.502]}>
          <boxGeometry args={[0.38, 0.14, 0.06]} />
          <meshStandardMaterial
            color={headlightsOn ? '#f8fcff' : '#dce4ed'}
            emissive={headlightsOn ? '#ffffff' : '#000000'}
            emissiveIntensity={headlightsOn ? 1.5 : 0}
            roughness={0.1}
            metalness={0.3}
          />
        </mesh>

        {/* Quad JDM Tail lamps */}
        {[-width * 0.38, -width * 0.24, width * 0.24, width * 0.38].map((tx, idx) => (
          <mesh key={idx} position={[tx, bodyH * 0.6, -length * 0.504]} rotation={[0, Math.PI, 0]}>
            <cylinderGeometry args={[0.095, 0.095, 0.05, 14]} />
            <meshStandardMaterial
              color={reversing && idx % 2 === 1 ? '#f8fafc' : braking ? '#ff1744' : '#991b1b'}
              emissive={braking ? '#ff1744' : '#500505'}
              emissiveIntensity={braking ? 1.8 : 0.3}
              roughness={0.15}
            />
          </mesh>
        ))}

        {/* Japanese license plate */}
        <mesh position={[0, bodyH * 0.32, -length * 0.505]}>
          <boxGeometry args={[0.44, 0.22, 0.03]} />
          <meshStandardMaterial color={spec.vehicleClass === 'kei' ? '#f5d033' : '#f1f5f9'} roughness={0.5} />
        </mesh>
      </group>

      {/* 4 Detailed Spinning & Steering Wheels with Chrome Rims & Discs */}
      {wheelPositions.map((wp) => (
        <group
          key={wp.key}
          position={[wp.x, wheelRadius, wp.z]}
          rotation={[0, wp.front ? steerVisual : 0, 0]}
        >
          <group rotation={[wheelSpin, 0, Math.PI / 2]}>
            <mesh castShadow>
              <cylinderGeometry args={[wheelRadius, wheelRadius, wheelWidth, 22]} />
              <meshStandardMaterial color="#181b20" roughness={0.9} />
            </mesh>
            {/* Outer Alloy Rim */}
            <mesh>
              <cylinderGeometry args={[wheelRadius * 0.64, wheelRadius * 0.64, wheelWidth + 0.015, 16]} />
              <meshStandardMaterial color="#cfd5dc" metalness={0.9} roughness={0.16} envMapIntensity={1.6} />
            </mesh>
            {/* Inner Dark Recess / Disc Brake Hint */}
            <mesh>
              <cylinderGeometry args={[wheelRadius * 0.42, wheelRadius * 0.42, wheelWidth + 0.024, 12]} />
              <meshStandardMaterial color="#374151" metalness={0.6} roughness={0.4} />
            </mesh>
            {/* Center Cap */}
            <mesh>
              <cylinderGeometry args={[wheelRadius * 0.14, wheelRadius * 0.14, wheelWidth + 0.035, 10]} />
              <meshStandardMaterial color={spec.accentColor} metalness={0.7} roughness={0.25} />
            </mesh>
          </group>
        </group>
      ))}
    </group>
  );
};
