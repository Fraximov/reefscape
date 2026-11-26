import { ChevronDown, TriangleAlert } from 'lucide-react';
import type { ClearanceIssue } from '../../engine/clearanceAnalyzer';
import { useStudioStore } from '../../store/useStudioStore';
import type { UnitSystem } from '../../types/schema';
import { formatLength } from '../../utils/units';

const surfaces = {
  left: 'Left glass',
  right: 'Right glass',
  front: 'Front glass',
  back: 'Back glass',
  overflow: 'Overflow box',
  waterline: 'Waterline',
};

function clearanceLabel(issue: ClearanceIssue, units: UnitSystem) {
  const surface = surfaces[issue.surface];
  const length = `${formatLength(Math.abs(issue.distanceMm), units)} ${units}`;
  if (issue.surface === 'waterline') return `${length} above the waterline`;
  if (issue.surface === 'overflow' && issue.distanceMm === 0) return 'Overflow box contact or overlap';
  if (issue.distanceMm < 0) return `${surface} · ${length} past the pane`;
  return `${surface} · ${length} gap`;
}

export function ClearanceHud() {
  const rocks = useStudioStore((state) => state.project.placedRocks);
  const issues = useStudioStore((state) => state.clearanceIssues);
  const units = useStudioStore((state) => state.project.units);
  const select = useStudioStore((state) => state.selectRock);

  const rows = rocks.flatMap((rock) => rock.visible
    ? (issues[rock.instanceId] ?? []).map((issue) => ({ rock, issue }))
    : []);
  rows.sort((left, right) => left.issue.distanceMm - right.issue.distanceMm);
  const first = rows[0];
  if (!first) return null;

  return (
    <details className="clearance-hud">
      <summary>
        <TriangleAlert size={16} aria-hidden="true" />
        <span>
          <strong>{rows.length} clearance {rows.length === 1 ? 'warning' : 'warnings'}</strong>
          <small>{clearanceLabel(first.issue, units)}</small>
        </span>
        <ChevronDown size={15} className="clearance-chevron" aria-hidden="true" />
      </summary>
      <ul aria-label="Clearance warnings">
        {rows.map(({ rock, issue }) => (
          <li key={`${rock.instanceId}-${issue.surface}`}>
            <button type="button" onClick={() => select(rock.instanceId)}>
              <span>{rock.name}</span>
              <small>{clearanceLabel(issue, units)}</small>
            </button>
          </li>
        ))}
      </ul>
    </details>
  );
}
