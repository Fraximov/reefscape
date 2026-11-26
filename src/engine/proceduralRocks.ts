import { BufferAttribute, BufferGeometry, Color, MeshStandardMaterial, Matrix4, Vector3 } from 'three';
import { SimplexNoise } from 'three/addons/math/SimplexNoise.js';
import { MarchingCubes } from 'three/addons/objects/MarchingCubes.js';
import { starterRocks } from '../data/starterRocks';
import type { StarterRockId } from '../data/starterRocks';
import { mmToMeters } from '../utils/units';

type Ellipsoid = [x: number, y: number, z: number, radiusX: number, radiusY: number, radiusZ: number, angle?: number];

interface RockRecipe {
  seed: number;
  stone: Ellipsoid[];
  hollows?: Ellipsoid[];
  colors: [string, string, string];
  layers?: number;
}

const recipes: Record<StarterRockId, RockRecipe> = {
  'base-boulder': {
    seed: 613,
    stone: [
      [-.14, -.12, .02, .69, .57, .7, -.22], [.35, -.17, .18, .44, .45, .47, .28],
      [.05, .24, -.12, .54, .39, .54, .47], [-.39, -.26, -.28, .42, .37, .42],
    ],
    hollows: [[.32, -.04, .6, .22, .16, .24], [-.4, .33, .34, .15, .18, .17]],
    colors: ['#6c6254', '#d3c1a3', '#aa967b'],
  },
  'flat-shelf': {
    seed: 420,
    stone: [
      [-.06, .01, .02, .81, .38, .69, .09], [-.39, -.09, .33, .43, .31, .42, -.15],
      [.49, -.03, -.17, .39, .32, .47, -.2], [.03, -.37, -.16, .43, .29, .42, -.12],
    ],
    hollows: [[.51, -.26, .32, .46, .19, .44]],
    colors: ['#746b58', '#ded0ac', '#aa9270'],
    layers: 1,
  },
  'reef-arch': {
    seed: 381,
    stone: [
      [-.54, -.31, .10, .31, .53, .51, -.29], [.55, -.34, -.03, .29, .48, .47, .2],
      [-.38, .28, .03, .27, .44, .49, -.68], [.34, .31, -.05, .3, .38, .48, .76],
      [-.07, .47, -.06, .47, .25, .51, -.08],
    ],
    hollows: [[0, -.41, .04, .36, .65, 1.14, .06]],
    colors: ['#65574c', '#c5b498', '#8f7472'],
  },
  'branch-tonga': {
    seed: 872,
    stone: [
      [-.05, -.42, .08, .54, .25, .54, .12], [-.35, -.11, .01, .24, .5, .24, .63],
      [-.55, .28, -.03, .2, .42, .19, .36], [-.29, .19, .36, .17, .34, .25, -.49],
      [.22, -.09, -.19, .23, .51, .26, -1], [.5, .21, -.34, .22, .49, .22, -.45],
      [.63, .39, .02, .22, .32, .19, -.79], [.21, .21, .32, .19, .38, .31, -.25],
    ],
    colors: ['#665c4f', '#dfd1b9', '#a58d79'],
  },
  'pillar-spire': {
    seed: 551,
    stone: [
      [-.04, -.49, -.03, .64, .3, .63], [-.13, -.19, -.02, .53, .43, .49, -.18],
      [.04, .1, .06, .46, .46, .46, -.31], [.12, .49, -.05, .34, .36, .35, .08],
      [-.32, .17, .06, .39, .27, .37, .46],
    ],
    hollows: [[.47, -.27, .45, .21, .19, .28], [-.18, .22, .45, .25, .17, .21]],
    colors: ['#62594f', '#cdbfab', '#927e6d'],
    layers: .38,
  },
  'cave-ledge': {
    seed: 963,
    stone: [
      [-.07, -.2, -.15, .75, .57, .63, .16], [-.39, -.38, .19, .41, .33, .55, -.32],
      [.48, -.3, .03, .38, .41, .57, .16], [.12, .27, .11, .66, .36, .67, -.12],
    ],
    hollows: [[.05, -.44, .49, .48, .46, .65, -.12], [-.40, .23, .52, .19, .14, .22]],
    colors: ['#685e54', '#cbbb9a', '#97766a'],
    layers: .52,
  },
};

function createSampler(spots: Ellipsoid[]) {
  return spots.map(([x, y, z, rx, ry, rz, angle = 0]) => {
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    return (px: number, py: number, pz: number) => {
      const dx = px - x;
      const dy = py - y;
      return Math.hypot((cos * dx + sin * dy) / rx, (cos * dy - sin * dx) / ry, (pz - z) / rz) - 1;
    };
  });
}

function smoothMin(a: number, b: number, blend: number) {
  const gap = Math.max(blend - Math.abs(a - b), 0);
  return Math.min(a, b) - gap * gap / (4 * blend);
}

function createNoise(seed: number) {
  return new SimplexNoise({
    random() {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 0x100000000;
    },
  });
}

export function createStarterRockMaterial() {
  return new MeshStandardMaterial({ vertexColors: true, roughness: .94 });
}

export function createStarterRockGeometry(id: StarterRockId, material: MeshStandardMaterial): BufferGeometry {
  const recipe = recipes[id];
  const shape = createSampler(recipe.stone);
  const holes = createSampler(recipe.hollows ?? []);
  const simplex = createNoise(recipe.seed);
  const noise = (x: number, y: number, z: number, f: number) => simplex.noise3d(x * f, y * f, z * f);
  const resolution = 40;
  const volume = new MarchingCubes(resolution, material, false, false, 30_000);
  volume.isolation = 0;

  for (let iz = 0; iz < resolution; iz++) {
    for (let iy = 0; iy < resolution; iy++) {
      for (let ix = 0; ix < resolution; ix++) {
        const x = 2.4 * (ix / resolution - .5);
        const y = 2.4 * (iy / resolution - .5);
        const z = 2.4 * (iz / resolution - .5);
        let field = Infinity;
        for (const lobe of shape) field = smoothMin(field, lobe(x, y, z), .33);
        for (const hollow of holes) field = -smoothMin(-field, hollow(x, y, z), .12);
        const pits = Math.max(0, noise(x + 3, y, z, 16) - .26) ** 1.6 * .9;
        const grain = .14 * noise(x, y, z, 3.2) + .15 * noise(x, y, z, 7.4) + .07 * noise(x, y, z, 15);
        const bedding = (recipe.layers ?? 0) * .07 * Math.sin(y * 55 + noise(x, y, z, 3.6) * 2);
        volume.setCell(ix, iy, iz, -(Math.max(field, -y - .6) + grain + pits + bedding));
      }
    }
  }
  volume.update();

  const count = volume.count;
  const positions = volume.positionArray.slice(0, count * 3);
  const colors = new Float32Array(positions.length);
  const [shadow, face, accent] = recipe.colors.map((value) => new Color(value));
  const color = new Color();
  for (let i = 0; i < positions.length; i += 3) {
    const x = positions[i];
    const y = positions[i + 1];
    const z = positions[i + 2];
    const grain = noise(x, y, z, 24);
    const pores = Math.max(0, grain - .19);
    const bands = (recipe.layers ?? 0) * .12 * Math.sin(y * 70 + noise(x, y, z, 5) * 2);
    const brightness = Math.min(1, Math.max(0, .7 + noise(x, y, z, 5) * .29 - pores * 1.05 + bands));
    color.copy(shadow).lerp(face, brightness);
    color.lerp(accent, Math.max(0, noise(x + 2, y, z, 9) - .14) * .65).toArray(colors, i);
  }

  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new BufferAttribute(volume.normalArray.slice(0, count * 3), 3));
  geometry.setAttribute('color', new BufferAttribute(colors, 3));
  volume.geometry.dispose();

  geometry.computeBoundingBox();
  const bounds = geometry.boundingBox!;
  const center = bounds.getCenter(new Vector3());
  const extent = bounds.getSize(new Vector3());
  const dimensions = starterRocks[id].dimensionsMm;
  geometry.translate(-center.x, -bounds.min.y, -center.z);
  geometry.applyMatrix4(new Matrix4().makeScale(
    mmToMeters(dimensions.x) / extent.x,
    mmToMeters(dimensions.y) / extent.y,
    mmToMeters(dimensions.z) / extent.z,
  ));
  geometry.computeBoundingSphere();
  return geometry;
}
