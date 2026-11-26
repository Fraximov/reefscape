import { OrbitControls } from '@react-three/drei';
import { Canvas } from '@react-three/fiber';
import { ChevronDown, X } from 'lucide-react';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { DoubleSide, Plane, Vector3 } from 'three';
import type { WebGLRenderer } from 'three';
import { exportCalibratedScan, triangleWarningThreshold, trimScan } from '../../engine/meshNormalizer';
import type { ScanDraft } from '../../engine/meshNormalizer';
import { maximumTrimPercent } from '../../engine/trimRockGeometry';
import { renderRockThumbnails } from '../../engine/rockThumbnails';
import { calibrateScan } from '../../engine/scanCalibration';
import type { MeasurementUnit, ScanAxis, ScanDimensions } from '../../engine/scanCalibration';
import { rockLibraryRepository } from '../../storage/indexedDbRepository';
import type { RockAsset } from '../../types/schema';
import { formatLength, fromDisplayUnits, metersToMm } from '../../utils/units';

const axes: [keyof ScanDimensions, string][] = [['x', 'X · Length'], ['y', 'Y · Height'], ['z', 'Z · Depth']];
const unitLabels = { mm: 'mm', cm: 'cm', in: 'in' };

function Dimensions({ dimensions, unit }: { dimensions: ScanDimensions; unit?: MeasurementUnit }) {
  return (
    <dl className="scan-dimensions">
      {axes.map(([axis, label]) => {
        const millimeters = dimensions[axis];
        const value = unit === 'in' ? millimeters / fromDisplayUnits(1, 'in') : unit === 'cm' ? millimeters / 10 : millimeters;
        return (
          <div key={axis}>
            <dt>{label}</dt>
            <dd>{value.toLocaleString('en', { maximumSignificantDigits: 6 })}{unit && ` ${unit}`}</dd>
          </div>
        );
      })}
    </dl>
  );
}

export default function CalibrationModal({
  draft,
  onCancel,
  onSaved,
}: {
  draft: ScanDraft;
  onCancel: () => void;
  onSaved: (asset: RockAsset) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const renderer = useRef<WebGLRenderer>(null);
  const mutation = useRef(false);
  const [axis, setAxis] = useState<ScanAxis>('longest');
  const [units, setUnits] = useState<MeasurementUnit>('mm');
  const [length, setLength] = useState('');
  const [trimPercent, setTrimPercent] = useState(0);
  const [trimmed, setTrimmed] = useState<{ cut: number; scan?: ScanDraft; error?: string }>();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const largest = Math.max(draft.dimensions.x, draft.dimensions.y, draft.dimensions.z);
  const cut = draft.dimensions.y * trimPercent / 100;
  const effective = cut === 0 ? draft : trimmed?.cut === cut ? trimmed.scan : undefined;
  const trimError = cut > 0 && trimmed?.cut === cut ? trimmed.error : undefined;
  const calibration = effective && calibrateScan(effective.dimensions, axis, length, units);
  const trimLabel = cut === 0 ? '0 mm' : calibration ? `${formatLength(metersToMm(cut * calibration.scale), 'mm')} mm` : `${trimPercent}% of height`;
  const previewHeight = draft.dimensions.y / largest;
  const plane = useMemo(() => new Plane(new Vector3(0, 1, 0)), []);
  const previewMaterials = useMemo(() => draft.mesh.material.map((material) => {
    const clone = material.clone();
    clone.clippingPlanes = [plane];
    return clone;
  }), [draft, plane]);

  useLayoutEffect(() => { plane.constant = -cut / largest; }, [cut, largest, plane]);
  useEffect(() => () => previewMaterials.forEach((material) => material.dispose()), [previewMaterials]);

  useEffect(() => {
    if (cut === 0) {
      setTrimmed(undefined);
      return;
    }
    let scan: ScanDraft | undefined;
    const timer = window.setTimeout(() => {
      try {
        scan = trimScan(draft, cut);
        setTrimmed({ cut, scan });
      } catch (problem) {
        setTrimmed({ cut, error: problem instanceof Error ? problem.message : 'This scan could not be trimmed.' });
      }
    }, 140);
    return () => {
      window.clearTimeout(timer);
      scan?.dispose();
    };
  }, [cut, draft]);

  useEffect(() => {
    const modal = dialog.current;
    modal?.showModal();
    return () => modal?.close();
  }, []);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!calibration || !effective || mutation.current) return;
    mutation.current = true;
    setSaving(true);
    setError('');
    try {
      const model = await exportCalibratedScan(effective, calibration.scale);
      let thumbnailDataUrl: string | undefined;
      if (renderer.current && !renderer.current.getContext().isContextLost()) {
        thumbnailDataUrl = renderRockThumbnails(
          renderer.current, new Map([['scan', effective.mesh.geometry]]), effective.mesh.material, 256,
        ).scan;
      }
      const id = crypto.randomUUID();
      const asset: RockAsset = {
        id,
        blobKey: id,
        name: draft.name,
        source: 'user-upload',
        dimensionsMm: calibration.dimensionsMm,
        calibrationScale: calibration.scale,
        triangleCount: effective.triangleCount,
        thumbnailDataUrl,
        createdAt: new Date().toISOString(),
      };
      await rockLibraryRepository.save(asset, model);
      onSaved(asset);
    } catch (error) {
      setError(error instanceof DOMException && error.name === 'QuotaExceededError'
        ? 'Browser storage is full. Free up space and try again.'
        : error instanceof Error ? error.message : 'The scan could not be saved.');
      setSaving(false);
      mutation.current = false;
    }
  }

  return (
    <dialog
      ref={dialog}
      className="calibration-dialog"
      aria-labelledby="calibration-heading"
      onCancel={(event) => { event.preventDefault(); if (!mutation.current) onCancel(); }}
    >
      <form onSubmit={save}>
        <header className="calibration-header">
          <div>
            <h2 id="calibration-heading">Calibrate scan</h2>
            <p>{draft.filename} · {draft.triangleCount.toLocaleString('en')} triangles</p>
          </div>
          <button aria-label="Close calibration" type="button" disabled={saving} onClick={onCancel}><X size={19} /></button>
        </header>

        <div className="calibration-body">
          <section className="scan-preview" aria-label="Scan preview">
            <Canvas
              dpr={[1, 1.5]}
              camera={{ position: [1.45, .95 + previewHeight / 2, 1.72], fov: 34 }}
              onCreated={({ gl }) => { gl.localClippingEnabled = true; renderer.current = gl; }}
              fallback={<p className="viewport-message">WebGL is required for the scan preview.</p>}
            >
              <hemisphereLight color="#e9faff" groundColor="#bdaa8a" intensity={2.3} />
              <directionalLight color="#fff1df" position={[-2, 4, 3]} intensity={2.1} />
              <directionalLight color="#b1e4f0" position={[2, 1, -3]} intensity={1.2} />
              <group scale={1 / largest}>
                <mesh geometry={draft.mesh.geometry} material={previewMaterials} dispose={null} />
              </group>
              {cut > 0 && (
                <mesh position={[0, cut / largest, 0]} rotation={[-Math.PI / 2, 0, 0]}>
                  <planeGeometry args={[Math.max(.06, draft.dimensions.x / largest * 1.08), Math.max(.06, draft.dimensions.z / largest * 1.08)]} />
                  <meshBasicMaterial color="#74efcb" transparent opacity={0.23} side={DoubleSide} depthWrite={false} />
                </mesh>
              )}
              <OrbitControls target={[0, previewHeight / 2, 0]} autoRotate autoRotateSpeed={1.5} enablePan={false} />
            </Canvas>
          </section>

          <div className="calibration-controls">
            {draft.dimensions.y > 0 && (
              <div className="scan-trim">
                <label htmlFor="scan-trim">Trim bottom <output htmlFor="scan-trim">{trimLabel}</output></label>
                <input id="scan-trim" type="range" min={0} max={maximumTrimPercent} step={0.5} value={trimPercent}
                  aria-valuetext={trimLabel} aria-describedby="trim-help" disabled={saving}
                  onChange={(event) => { setError(''); setTrimPercent(Number(event.target.value)); }} />
                <p id="trim-help">Raise the cut plane to remove the table or floor. The cut is shown in millimeters after calibration.</p>
              </div>
            )}
            <p className="calibration-instructions">Measure one axis of the real rock to set its scale.</p>
            <label htmlFor="scan-axis">Measured axis</label>
            <div className="select-wrap">
              <select id="scan-axis" value={axis} disabled={saving} onChange={(event) => setAxis(event.target.value as ScanAxis)}>
                <option value="longest">Longest axis</option>
                {axes.map(([key, label]) => <option key={key} value={key}>{label}</option>)}
              </select>
              <ChevronDown size={15} aria-hidden="true" />
            </div>
            <label htmlFor="scan-length">Real-world length</label>
            <div className="scan-measurement">
              <input
                id="scan-length"
                autoFocus
                inputMode="decimal"
                placeholder="e.g. 260"
                autoComplete="off"
                value={length}
                disabled={saving}
                onChange={(event) => setLength(event.target.value)}
                aria-invalid={Boolean(effective && length.trim() && !calibration) || undefined}
              />
              <div className="select-wrap">
                <select aria-label="Measurement unit" value={units} disabled={saving} onChange={(event) => setUnits(event.target.value as MeasurementUnit)}>
                  {Object.entries(unitLabels).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
                </select>
                <ChevronDown size={15} aria-hidden="true" />
              </div>
            </div>
            {effective && <div className="calibration-dimensions">
              <p>{calibration ? 'Calibrated dimensions' : 'Source dimensions'}</p>
              <Dimensions dimensions={calibration?.dimensionsMm ?? effective.dimensions} unit={calibration ? units : undefined} />
              {cut > 0 && <p className="trim-result">{effective.triangleCount.toLocaleString('en')} triangles after trimming</p>}
            </div>}
            {!effective && !trimError && <p className="scan-notice" role="status">Updating the trim…</p>}
            {draft.triangleCount > triangleWarningThreshold && (
              <p className="scan-warning">This scan has over 120,000 triangles. A simpler mesh can improve viewport performance.</p>
            )}
            {effective && length.trim() && !calibration && <p className="field-error">Enter a positive length for an axis with a measurable span.</p>}
            {trimError && <p className="field-error" role="alert">{trimError}</p>}
            {error && <p className="field-error" role="alert">{error}</p>}
          </div>
        </div>

        <footer className="calibration-footer">
          <button type="button" className="secondary-button" disabled={saving} onClick={onCancel}>Cancel</button>
          <button type="submit" className="primary-button" disabled={!calibration || saving}>
            {saving ? 'Saving rock…' : 'Save to library'}
          </button>
        </footer>
      </form>
    </dialog>
  );
}
