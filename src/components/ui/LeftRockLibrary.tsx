import { Mountain, Plus, Upload } from 'lucide-react';
import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import type { DragEvent } from 'react';
import { PhoneScanGuide } from './PhoneScanGuide';
import { starterRocks } from '../../data/starterRocks';
import type { ScanDraft } from '../../engine/meshNormalizer';
import { useStudioStore } from '../../store/useStudioStore';
import type { RockAsset } from '../../types/schema';
import { formatLength } from '../../utils/units';

const CalibrationModal = lazy(() => import('./CalibrationModal'));

export function LeftRockLibrary() {
  const thumbnails = useStudioStore((state) => state.rockThumbnails);
  const assets = useStudioStore((state) => state.importedRocks);
  const modelError = useStudioStore((state) => Object.values(state.modelErrors)[0]);
  const units = useStudioStore((state) => state.project.units);
  const add = useStudioStore((state) => state.addStarterRock);
  const place = useStudioStore((state) => state.addImportedRock);
  const register = useStudioStore((state) => state.registerImportedRock);
  const transforming = useStudioStore((state) => Boolean(state.isTransforming || state.physicsRunning));
  const [draft, setDraft] = useState<ScanDraft | null>(null);
  const [preparing, setPreparing] = useState(false);
  const [draggingFiles, setDraggingFiles] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const input = useRef<HTMLInputElement>(null);
  const currentDraft = useRef<ScanDraft>(null);
  const mounted = useRef(false);
  const importPending = useRef(false);
  const disabled = transforming || preparing || Boolean(draft);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      currentDraft.current?.dispose();
    };
  }, []);

  function closeDraft() {
    currentDraft.current?.dispose();
    currentDraft.current = null;
    setDraft(null);
  }

  async function importFiles(files: File[]) {
    if (!files.length || importPending.current || currentDraft.current || transforming) return;
    importPending.current = true;
    setPreparing(true);
    setError('');
    setNotice('');
    try {
      const { prepareScan } = await import('../../engine/meshNormalizer');
      const model = await prepareScan(files);
      if (mounted.current) {
        currentDraft.current = model;
        setDraft(model);
      } else model.dispose();
    } catch (error) {
      if (mounted.current) setError(error instanceof Error ? error.message : 'The scan could not be opened.');
    } finally {
      importPending.current = false;
      if (mounted.current) setPreparing(false);
    }
  }

  function dragOver(event: DragEvent<HTMLDivElement>) {
    if (!event.dataTransfer.types.includes('Files')) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = disabled ? 'none' : 'copy';
    setDraggingFiles(!disabled);
  }

  function onSaved(asset: RockAsset) {
    register(asset);
    setNotice(`${asset.name} saved. Select it below to place it.`);
    closeDraft();
  }

  return (
    <section className="rock-library settings" aria-labelledby="rock-library-heading">
      <div className="settings-title library-title">
        <Mountain size={17} aria-hidden="true" />
        <h2 id="rock-library-heading">Rock library</h2>
        <button type="button" className="scan-import" aria-label="Import scan" aria-describedby="scan-formats" disabled={disabled} onClick={() => input.current?.click()}>
          <Upload size={15} aria-hidden="true" /> {preparing ? 'Reading…' : 'Import'}
        </button>
      </div>
      <div className="starter-grid" role="group" aria-label="Starter rocks">
        {Object.values(starterRocks).map(({ id, name }) => (
          <button key={id} className="starter-rock" type="button" aria-label={`Add ${name}`} title={`Add ${name}`} disabled={transforming} onClick={() => add(id)}>
            <span className="starter-preview" aria-hidden="true">
              {thumbnails[id] ? <img src={thumbnails[id]} alt="" draggable={false} /> : <Mountain size={23} />}
              <Plus className="add-rock-icon" size={14} />
            </span>
            <span className="starter-name">{name}</span>
          </button>
        ))}
      </div>

      <section className="scan-library" aria-labelledby="scan-library-heading">
        <h3 id="scan-library-heading">My scans</h3>
        <div
          className="scan-dropzone"
          data-dragging={draggingFiles || undefined}
          onDragOver={dragOver}
          onDragLeave={(event) => {
            if (!(event.relatedTarget instanceof Node) || !event.currentTarget.contains(event.relatedTarget)) setDraggingFiles(false);
          }}
          onDrop={(event) => {
            event.preventDefault();
            setDraggingFiles(false);
            if (!disabled) void importFiles(Array.from(event.dataTransfer.files));
          }}
        >
          <p id="scan-formats">Drop a GLB, GLTF, OBJ, or STL here.</p>
          <input
            type="file"
            ref={input}
            hidden
            multiple
            aria-label="Scan and companion files"
            accept=".glb,.gltf,.obj,.stl,.bin,.mtl,.png,.jpg,.jpeg,.webp,.bmp,.gif"
            onChange={(event) => {
              const files = Array.from(event.target.files ?? []);
              event.target.value = '';
              void importFiles(files);
            }}
          />
        </div>
        <PhoneScanGuide />
        {error && <p className="field-error scan-notice" role="alert">{error}</p>}
        {modelError && <p className="field-error scan-notice" role="alert">{modelError}</p>}
        {notice && <p className="scan-notice" role="status">{notice}</p>}
        {assets.length > 0 && (
          <ul className="scan-assets">
            {assets.map((asset) => (
              <li key={asset.id}>
                <button type="button" disabled={transforming} aria-label={`Add ${asset.name}`} title={asset.name} onClick={() => place(asset.id)}>
                  <span className="scan-asset-image" aria-hidden="true">
                    {asset.thumbnailDataUrl ? <img src={asset.thumbnailDataUrl} alt="" draggable={false} /> : <Mountain size={20} />}
                  </span>
                  <span className="scan-asset-info">
                    <span>{asset.name}</span>
                    <small>{formatLength(asset.dimensionsMm.x, units)} × {formatLength(asset.dimensionsMm.z, units)} × {formatLength(asset.dimensionsMm.y, units)} {units}</small>
                  </span>
                  <Plus size={15} className="scan-asset-add" aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      {draft && (
        <Suspense fallback={<p className="scan-notice" role="status">Opening calibration…</p>}>
          <CalibrationModal draft={draft} onCancel={closeDraft} onSaved={onSaved} />
        </Suspense>
      )}
    </section>
  );
}
