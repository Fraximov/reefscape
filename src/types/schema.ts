import type { CoralZone } from '../data/coralZones';

export type UnitSystem = 'mm' | 'in';

export interface DimensionsMm {
  length: number; // X, left to right
  width: number; // Z, front to back
  height: number; // Y, bottom to top
}

export interface OverflowBoxConfig {
  enabled: boolean;
  placement: 'back-center' | 'back-left' | 'back-right';
  lengthMm: number;
  depthMm: number;
}

export interface TankConfig {
  id: string;
  name: string;
  presetId?: string;
  innerDimensionsMm: DimensionsMm;
  glassThicknessMm: number;
  waterlineOffsetMm: number;
  sandDepthMm: number;
  clearanceMarginMm: number;
  overflowBox: OverflowBoxConfig;
}

export type RockSource = 'procedural-starter' | 'user-upload' | 'ios-companion';

export interface RockAsset {
  id: string;
  name: string;
  source: RockSource;
  blobKey?: string;
  proceduralPreset?:
    | 'base-boulder'
    | 'flat-shelf'
    | 'reef-arch'
    | 'branch-tonga'
    | 'pillar-spire'
    | 'cave-ledge';
  dimensionsMm: { x: number; y: number; z: number };
  calibrationScale: number;
  triangleCount: number;
  thumbnailDataUrl?: string;
  createdAt: string;
}

export interface PlacedRock {
  instanceId: string;
  assetId: string;
  name: string;
  position: [number, number, number]; // meters relative to the tank floor center
  rotation: [number, number, number]; // Euler XYZ in radians
  scale: number;
  locked: boolean;
  visible: boolean;
  buildStep: number;
}

export interface LightFixture {
  id: string;
  name: string;
  position: [number, number, number];
  intensity: number;
  beamAngleDeg: number;
  kelvin: number;
  enabled: boolean;
}

export interface CoralPin {
  id: string;
  rockId: string;
  zone: CoralZone;
  position: [number, number, number];
  normal: [number, number, number];
  growthRadius: number;
}

export interface ReefProject {
  schemaVersion: 1;
  id: string;
  name: string;
  units: UnitSystem;
  tank: TankConfig;
  lights: LightFixture[];
  placedRocks: PlacedRock[];
  coralPins?: CoralPin[];
  updatedAt: string;
}
