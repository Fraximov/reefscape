import { BoxGeometry, Mesh } from 'three';
import { describe, expect, it } from 'vitest';
import { createPresetTank } from '../src/data/tankPresets';
import { simulateRocks } from '../src/engine/physicsEngine';
import type { PlacedRock } from '../src/types/schema';

const tank = createPresetTank('red-sea-reefer-250', 'test-tank')!;

function block(id: string, y: number, locked = false): [PlacedRock, Mesh] {
  const rock: PlacedRock = {
    instanceId: id, assetId: 'base-boulder', name: id, position: [0, y, 0], rotation: [0, 0, 0],
    buildStep: 1, visible: true, locked, scale: 1,
  };
  const geometry = new BoxGeometry(.15, .07, .13).translate(0, .035, 0);
  const mesh = new Mesh(geometry);
  mesh.position.y = y;
  return [rock, mesh];
}

describe('on-demand reef physics', () => {
  it('settles on the sandbed and on another rock', async () => {
    const [rock, mesh] = block('drop', .35);
    const [support, stand] = block('support', .035);
    const onSand = await simulateRocks(tank, [rock], new Map([['drop', mesh]]), 'drop', 'drop');
    expect(onSand.poses.drop.position[1]).toBeCloseTo(.035, 2);

    const onRock = await simulateRocks(tank, [rock, support], new Map([['drop', mesh], ['support', stand]]), 'drop', 'drop');
    expect(onRock.poses.drop.position[1]).toBeCloseTo(.105, 2);
    expect(onRock.poses.support).toBeUndefined();
    mesh.geometry.dispose();
    stand.geometry.dispose();
  });

  it('flags movement and keeps locked and hidden rocks out of the results', async () => {
    const [rock, mesh] = block('floating', .26);
    const [locked, stand] = block('mounted', .035, true);
    const [hidden, invisible] = block('hidden', .45);
    hidden.visible = false;
    const result = await simulateRocks(tank, [rock, locked, hidden], new Map([['floating', mesh], ['mounted', stand]]), 'stability');
    expect(result.flags).toHaveLength(1);
    expect(result.flags[0].id).toBe('floating');
    expect(result.flags[0].movementMm).toBeGreaterThan(100);
    expect(Object.keys(result.poses)).toEqual(['floating']);
    mesh.geometry.dispose();
    stand.geometry.dispose();
    invisible.geometry.dispose();
  });
});
