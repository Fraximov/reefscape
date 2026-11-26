import { Line } from '@react-three/drei';
import { useMemo } from 'react';
import {
  DataTexture,
  DoubleSide,
  LinearFilter,
  LinearMipmapLinearFilter,
  PlaneGeometry,
  RGBAFormat,
  SRGBColorSpace,
} from 'three';
import { overflowLayout, waterlineHeight } from '../../data/tankGeometry';
import type { TankConfig } from '../../types/schema';
import { mmToMeters } from '../../utils/units';
import type { TankSize } from './CameraController';

type Point = [number, number, number];
const ignoreRaycast = () => undefined;

function rectangularLoop(x: number, y: number, z: number): Point[] {
  return [[-x, y, -z], [x, y, -z], [x, y, z], [-x, y, z], [-x, y, -z]];
}

function Glass({ length, width, height, glass }: TankSize) {
  const x = length / 2 + glass;
  const z = width / 2 + glass;
  const top = useMemo(() => rectangularLoop(x, height, z), [x, height, z]);
  const bottom = useMemo(() => rectangularLoop(x, -glass, z), [x, glass, z]);
  const uprights = useMemo<Point[]>(() => [
    [-x, -glass, -z], [-x, height, -z],
    [x, -glass, -z], [x, height, -z],
    [x, -glass, z], [x, height, z],
    [-x, -glass, z], [-x, height, z],
  ], [x, z, glass, height]);
  const innerRim = useMemo(() => rectangularLoop(length / 2, height, width / 2), [length, height, width]);

  return (
    <group>
      <mesh position={[0, -glass / 2, 0]} raycast={ignoreRaycast} receiveShadow>
        <boxGeometry args={[x * 2, glass, z * 2]} />
        <meshPhysicalMaterial color="#559d9e" roughness={0.25} metalness={0.28} transparent opacity={0.44} depthWrite={false} />
      </mesh>
      {[-1, 1].map((side) => (
        <group key={side}>
          <mesh position={[side * (length / 2 + glass / 2), height / 2, 0]} raycast={ignoreRaycast}>
            <boxGeometry args={[glass, height, width]} />
            <meshPhysicalMaterial color="#79d1ca" transparent opacity={0.12} depthWrite={false} roughness={0.21} />
          </mesh>
          <mesh position={[0, height / 2, side * (width / 2 + glass / 2)]} raycast={ignoreRaycast}>
            <boxGeometry args={[x * 2, height, glass]} />
            <meshPhysicalMaterial color="#79d1ca" transparent opacity={0.11} depthWrite={false} roughness={0.21} />
          </mesh>
        </group>
      ))}
      <Line points={top} color="#a0d6d3" lineWidth={1.55} transparent opacity={0.84} depthWrite={false} raycast={ignoreRaycast} />
      <Line points={innerRim} color="#6cb6b1" lineWidth={1} transparent opacity={0.46} depthWrite={false} raycast={ignoreRaycast} />
      <Line points={bottom} color="#93d9d3" lineWidth={1.65} transparent opacity={0.84} depthWrite={false} raycast={ignoreRaycast} />
      <Line points={uprights} segments color="#b3e3dd" lineWidth={1.35} transparent opacity={0.74} depthWrite={false} raycast={ignoreRaycast} />
    </group>
  );
}

const sandResolution = 256;

function makeSandPixels() {
  const pixels = new Uint8Array(sandResolution * sandResolution * 4);
  let seed = 14;
  for (let y = 0; y < sandResolution; y++) {
    for (let x = 0; x < sandResolution; x++) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      const random = seed / 0x100000000;
      const broad = 5 * Math.sin(x * 0.13 + Math.cos(y * 0.075)) + 4 * Math.cos(y * 0.28 + x * 0.09);
      const grain = broad + (random - 0.52) * 39 - (random < 0.035 ? 51 : 0);
      const offset = (y * sandResolution + x) * 4;
      pixels[offset] = 192 + grain;
      pixels[offset + 1] = 179 + grain;
      pixels[offset + 2] = 151 + grain;
      pixels[offset + 3] = 255;
    }
  }
  return pixels;
}

const sandPixels = makeSandPixels();

function Sandbed({ length, width, depth }: { length: number; width: number; depth: number }) {
  const setSurface = (geometry: PlaneGeometry) => {
    const positions = geometry.attributes.position;
    for (let index = 0; index < positions.count; index++) {
      const x = positions.getX(index);
      const z = positions.getY(index);
      const taper = Math.cos(Math.PI * x / length) * Math.cos(Math.PI * z / width);
      const relief = (1.46 + Math.sin(40 * x + 12 * z) + 0.45 * Math.cos(71 * z - 28 * x)) * taper;
      positions.setZ(index, relief * Math.min(0.003, depth / 5));
    }
    positions.needsUpdate = true;
    geometry.computeVertexNormals();
    geometry.computeBoundingSphere();
  };

  if (depth === 0) return null;

  return (
    <group>
      <mesh position={[0, depth / 2, 0]}>
        <boxGeometry args={[length, depth, width]} />
        <meshStandardMaterial color="#a69b83" roughness={0.95} />
      </mesh>
      <mesh position={[0, depth + Math.min(depth / 4, 0.00015), 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[length, width, 64, 48]} onUpdate={setSurface} />
        <meshStandardMaterial roughness={0.93}>
          <dataTexture
            attach="map"
            args={[sandPixels, sandResolution, sandResolution, RGBAFormat]}
            colorSpace={SRGBColorSpace}
            generateMipmaps
            magFilter={LinearFilter}
            minFilter={LinearMipmapLinearFilter}
            onUpdate={(texture: DataTexture) => { texture.needsUpdate = true; }}
          />
        </meshStandardMaterial>
      </mesh>
    </group>
  );
}

const waterVertexShader = `
  varying vec2 surface;
  void main() {
    surface = position.xy;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const waterFragmentShader = `
  varying vec2 surface;
  void main() {
    vec2 p = surface * 95.0;
    float first = sin(p.x + 1.05 * sin(p.y * .76) + .56 * cos(p.y * 1.6 + p.x * .18));
    float second = cos(p.y * .9 + p.x * .43 + .85 * sin(p.x * .67 - p.y * .25));
    float strand = pow(1.0 - abs(first + second) * .5, 13.0);
    vec3 color = mix(vec3(.025, .15, .17), vec3(.27, .58, .56), strand * .64);
    gl_FragColor = vec4(color, .18 + strand * .13);
    #include <colorspace_fragment>
  }
`;

function Water({ length, width, surface, floor }: { length: number; width: number; surface: number; floor: number }) {
  const x = length / 2;
  const z = width / 2;
  const depth = surface - floor;
  const y = floor + depth / 2;
  const perimeter = useMemo(() => rectangularLoop(x, surface, z), [x, surface, z]);

  return (
    <group>
      {[-1, 1].map((side) => (
        <group key={side}>
          <mesh position={[side * x, y, 0]} rotation={[0, side * Math.PI / 2, 0]} raycast={ignoreRaycast}>
            <planeGeometry args={[width, depth]} />
            <meshBasicMaterial color="#168c95" transparent opacity={0.13} depthWrite={false} />
          </mesh>
          <mesh position={[0, y, side * z]} rotation={[0, side < 0 ? Math.PI : 0, 0]} raycast={ignoreRaycast}>
            <planeGeometry args={[length, depth]} />
            <meshBasicMaterial color="#168c95" transparent opacity={0.16} depthWrite={false} />
          </mesh>
        </group>
      ))}
      <mesh position={[0, surface, 0]} rotation={[-Math.PI / 2, 0, 0]} raycast={ignoreRaycast}>
        <planeGeometry args={[length, width]} />
        <shaderMaterial vertexShader={waterVertexShader} fragmentShader={waterFragmentShader} side={DoubleSide} transparent depthWrite={false} />
      </mesh>
      <Line points={perimeter} color="#72d9d3" lineWidth={1.35} transparent opacity={0.62} depthWrite={false} raycast={ignoreRaycast} />
    </group>
  );
}

function Overflow({ length, depth, height, x, z }: NonNullable<ReturnType<typeof overflowLayout>>) {
  const slots = 9;

  return (
    <group position={[x, height / 2, z]}>
      <mesh castShadow receiveShadow>
        <boxGeometry args={[length, height, depth]} />
        <meshStandardMaterial color="#17272a" metalness={0.3} roughness={0.53} />
      </mesh>
      {Array.from({ length: slots }, (_, index) => (
        <mesh
          key={index}
          position={[(index - (slots - 1) / 2) * length * 0.087, height / 2 - Math.min(0.016, height / 8), depth / 2 + 0.0002]}
        >
          <planeGeometry args={[length * 0.034, Math.min(0.016, height / 8)]} />
          <meshBasicMaterial color="#0a1114" />
        </mesh>
      ))}
    </group>
  );
}

export function TankAssembly({ tank, size, wet }: { tank: TankConfig; size: TankSize; wet: boolean }) {
  const sand = mmToMeters(tank.sandDepthMm);
  const waterline = waterlineHeight(tank);
  const overflow = overflowLayout(tank);

  return (
    <group>
      <Glass {...size} />
      <Sandbed length={size.length} width={size.width} depth={sand} />
      {overflow && <Overflow {...overflow} />}
      {wet && <Water length={size.length} width={size.width} surface={waterline} floor={sand} />}
    </group>
  );
}
