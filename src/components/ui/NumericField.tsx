import { useId, useState } from 'react';
import type { UnitSystem } from '../../types/schema';
import { formatLength, fromDisplayUnits } from '../../utils/units';

interface NumericFieldProps {
  label: string;
  axis?: string;
  value: number;
  units: UnitSystem | '°';
  min?: number;
  max?: number;
  disabled?: boolean;
  onCommit: (value: number) => void;
}

export function NumericField({ label, axis, value, units, min, max, disabled, onCommit }: NumericFieldProps) {
  const id = useId();
  const [draft, setDraft] = useState<string | null>(null);
  const [error, setError] = useState(false);
  const format = (value: number) => units === '°' ? Number(value.toFixed(2)).toString() : formatLength(value, units);
  const display = format(value);
  const bounded = min !== undefined && max !== undefined;
  const lower = bounded ? format(min) : undefined;
  const upper = bounded ? format(max) : undefined;

  function commit() {
    if (draft === null) return;
    const entry = draft.trim().replace(',', '.');

    if (entry === display) {
      setDraft(null);
      setError(false);
      return;
    }

    const parsed = /^[+-]?(?:\d+\.?\d*|\.\d+)$/.test(entry) ? Number(entry) : NaN;
    const next = entry === lower ? min! : entry === upper ? max! : units === '°' ? parsed : fromDisplayUnits(parsed, units);

    if (!Number.isFinite(next) || (bounded && (next < min || next > max))) {
      setError(true);
      return;
    }

    onCommit(next);
    setDraft(null);
    setError(false);
  }

  return (
    <div className="length-field">
      <div className="field-row">
        <label htmlFor={id}>
          {axis && <span className="axis" aria-hidden="true">{axis}</span>}{label}
        </label>
        <div className="input-with-unit">
          <input
            id={id}
            type="text"
            inputMode="decimal"
            autoComplete="off"
            spellCheck={false}
            disabled={disabled}
            value={draft ?? display}
            aria-invalid={error || undefined}
            aria-describedby={error ? `${id}-error` : undefined}
            onChange={(event) => {
              setDraft(event.target.value);
              setError(false);
            }}
            onBlur={commit}
            onKeyDown={(event) => {
              if (event.key === 'Enter') event.currentTarget.blur();
              if (event.key === 'Escape') {
                setDraft(null);
                setError(false);
              }
            }}
          />
          <span aria-hidden="true">{units}</span>
        </div>
      </div>
      {error && (
        <p id={`${id}-error`} className="field-error" role="alert">
          {bounded ? `Enter ${lower}–${upper} ${units}.` : 'Enter a number.'}
        </p>
      )}
    </div>
  );
}
