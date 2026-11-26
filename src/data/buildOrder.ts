import type { PlacedRock } from '../types/schema';

export function visibleBuildOrder(rocks: readonly PlacedRock[]) {
  return rocks.filter((rock) => rock.visible).sort((a, b) => a.buildStep - b.buildStep);
}

export function moveInBuildOrder(rocks: PlacedRock[], id: string, direction: -1 | 1) {
  const visible = visibleBuildOrder(rocks);
  const index = visible.findIndex((rock) => rock.instanceId === id);
  const neighbor = index >= 0 ? visible[index + direction] : undefined;
  if (!neighbor) return rocks;

  const ordered = [...rocks].sort((a, b) => a.buildStep - b.buildStep);
  const from = ordered.indexOf(visible[index]);
  const to = ordered.indexOf(neighbor);
  [ordered[from], ordered[to]] = [ordered[to], ordered[from]];
  const steps = new Map(ordered.map((rock, i) => [rock.instanceId, i + 1]));
  return rocks.map((rock) => {
    const buildStep = steps.get(rock.instanceId)!;
    return rock.buildStep === buildStep ? rock : { ...rock, buildStep };
  });
}
