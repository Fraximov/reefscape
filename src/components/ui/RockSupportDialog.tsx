import { OrbitControls } from '@react-three/drei';
import { Canvas } from '@react-three/fiber';
import { Download, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Box3, Group, Mesh, Vector3 } from 'three';
import { getStarterRock } from '../../data/starterRocks';
import { disposeModel } from '../../engine/modelResources';
import { createStarterRockGeometry, createStarterRockMaterial } from '../../engine/proceduralRocks';
import { collectSupportSurface, createRockSupport, exportSupportStl, supportConflicts } from '../../engine/rockSupport';
import type { RockSupport, SupportSurface } from '../../engine/rockSupport';
import { viewportSession } from '../../engine/viewportSession';
import { rockLibraryRepository } from '../../storage/indexedDbRepository';
import { useStudioStore } from '../../store/useStudioStore';
import type { PlacedRock } from '../../types/schema';
import { downloadFile } from '../../utils/downloadFile';
import { formatLength, metersToMm } from '../../utils/units';
import { NumericField } from './NumericField';

type Source = { root: Group; surface: SupportSurface };
type Preview = { source: Source; seat: number; fit: number } & ({ support: RockSupport } | { error: string });

export default function RockSupportDialog({ rock, close }: { rock: PlacedRock; close: () => void }) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const blobKey = useStudioStore((state) => state.importedRocks.find(({ id }) => id === rock.assetId)?.blobKey);
  const tank = useStudioStore((state) => state.project.tank);
  const rocks = useStudioStore((state) => state.project.placedRocks);
  const [source, setSource] = useState<Source>();
  const [preview, setPreview] = useState<Preview>();
  const [readError, setReadError] = useState('');
  const [exportError, setExportError] = useState('');
  const [seat, setSeat] = useState(16);
  const [fit, setFit] = useState(1);
  const [showRock, setShowRock] = useState(true);

  useEffect(() => {
    const dialog = dialogRef.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);

  useEffect(() => {
    let stopped = false;
    const root = new Group();
    setSource(undefined);
    setReadError('');
    void (async () => {
      const starter = getStarterRock(rock.assetId);
      if (starter) {
        const material = createStarterRockMaterial();
        root.add(new Mesh(createStarterRockGeometry(starter.id, material), material));
      } else {
        const blob = blobKey && await rockLibraryRepository.loadModel(blobKey);
        if (!blob) throw new Error('This rock’s scan is missing from the local library.');
        const { openSavedScan } = await import('../../engine/meshNormalizer');
        const model = await openSavedScan(blob);
        if (stopped) {
          disposeModel(model);
          return;
        }
        root.add(model);
      }
      root.position.fromArray(rock.position);
      root.rotation.set(...rock.rotation);
      root.scale.setScalar(rock.scale);
      setSource({ root, surface: collectSupportSurface(root) });
    })().catch((error: unknown) => {
      if (!stopped) setReadError(error instanceof Error ? error.message : 'The rock mesh could not be opened.');
    });
    return () => {
      stopped = true;
      disposeModel(root);
    };
  }, [blobKey, rock]);

  useEffect(() => {
    setExportError('');
    if (!source) return;
    try {
      const support = createRockSupport(source.surface, seat, fit);
      setPreview({ source, seat, fit, support });
      return () => support.geometry.dispose();
    } catch (error) {
      setPreview({ source, seat, fit, error: error instanceof Error ? error.message : 'The support could not be generated.' });
    }
  }, [source, seat, fit]);

  const current = preview?.source === source && preview?.seat === seat && preview?.fit === fit ? preview : undefined;
  const support = current && 'support' in current ? current.support : undefined;
  const size = support?.bounds.getSize(new Vector3());
  const conflicts = useMemo(() => support ? supportConflicts(support, tank, rocks.flatMap((item) => {
    const object = viewportSession.rocks.get(item.instanceId);
    return item.visible && item.instanceId !== rock.instanceId && object
      ? [{ name: item.name, bounds: new Box3().setFromObject(object) }]
      : [];
  })) : [], [rock.instanceId, rocks, support, tank]);
  const error = readError || (current && 'error' in current ? current.error : '') || exportError;

  function save() {
    if (!support) return;
    try {
      const filename = rock.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'rock';
      downloadFile(exportSupportStl(support), `${filename}-support.stl`);
      setExportError('');
    } catch {
      setExportError('The STL could not be saved. Try downloading it again.');
    }
  }

  return (
    <dialog ref={dialogRef} className="calibration-dialog support-dialog" aria-labelledby="support-heading"
      onCancel={(event) => { event.preventDefault(); close(); }}>
      <header className="calibration-header">
        <div>
          <h2 id="support-heading">Print rock support</h2>
          <p>{rock.name}</p>
        </div>
        <button type="button" aria-label="Close rock support" onClick={close}><X size={19} aria-hidden="true" /></button>
      </header>
      <div className="calibration-body">
        <section className="scan-preview support-preview" aria-label="Rock support preview">
          {support && source
            ? <SupportPreview source={source} support={support} showRock={showRock} />
            : <p className="support-preview-status" role="status">{error ? 'No support preview' : 'Generating support…'}</p>}
        </section>
        <div className="calibration-controls support-controls">
          <p className="calibration-instructions">The cradle runs from the tank floor to the underside of the rock in its current pose.</p>
          <NumericField label="Seat depth" value={seat} units="mm" min={6} max={35} onCommit={setSeat} />
          <NumericField label="Fit allowance" value={fit} units="mm" min={0.2} max={4} onCommit={setFit} />
          <label className="support-rock-toggle">
            <input type="checkbox" checked={showRock} disabled={!support} onChange={(event) => setShowRock(event.target.checked)} />
            Show rock
          </label>
          {size && (
            <dl className="calibration-dimensions scan-dimensions support-dimensions">
              {Object.entries({ Length: size.x, Width: size.z, Height: size.y }).map(([label, meters]) => (
                <div key={label}><dt>{label}</dt><dd>{formatLength(metersToMm(meters), 'mm')} mm</dd></div>
              ))}
            </dl>
          )}
          {conflicts.length > 0 && <p className="scan-warning" role="status">The support may overlap {conflicts.join(', ')}. Check the fit in the tank.</p>}
          {error && <p className="field-error" role="alert">{error}</p>}
        </div>
      </div>
      <footer className="calibration-footer">
        <button type="button" className="secondary-button" onClick={close}>Done</button>
        <button type="button" className="primary-button support-download" disabled={!support} onClick={save}>
          <Download size={16} aria-hidden="true" /> Download STL
        </button>
      </footer>
    </dialog>
  );
}

function SupportPreview({ source, support, showRock }: { source: Source; support: RockSupport; showRock: boolean }) {
  const bounds = showRock ? source.surface.bounds.clone().union(support.bounds) : support.bounds;
  const center = bounds.getCenter(new Vector3());
  const radius = bounds.getSize(new Vector3()).length() / 2;
  const [x, z] = support.origin;
  const target: [number, number, number] = [center.x - x, center.y, center.z - z];
  const camera: [number, number, number] = [target[0] + radius * 2, target[1] + radius * 1.65, target[2] + radius * 2.45];
  return (
    <Canvas dpr={[1, 1.5]} camera={{ position: camera, fov: 38, near: radius / 100, far: radius * 30 }}
      fallback={<p className="viewport-message">WebGL is required for the 3D preview.</p>}>
      <hemisphereLight color="#eafff8" groundColor="#c2aaa0" intensity={2.2} />
      <directionalLight position={camera} intensity={2.1} color="#f7fffa" />
      <mesh>
        <primitive object={support.geometry} attach="geometry" dispose={null} />
        <meshStandardMaterial color="#59b4a9" roughness={0.7} />
      </mesh>
      {showRock && (
        <group position={[-x, 0, -z]}>
          <primitive object={source.root} dispose={null} />
        </group>
      )}
      <OrbitControls target={target} enablePan={false} />
    </Canvas>
  );
}
