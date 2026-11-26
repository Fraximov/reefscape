import { Eye, Waves } from 'lucide-react';
import { useEffect, useState } from 'react';
import { coralZones } from '../../data/coralZones';
import { readSharedLayout } from '../../storage/cloudRepository';
import { useStudioStore } from '../../store/useStudioStore';
import { StudioViewport } from './StudioViewport';

export function SharedLayout({ token }: { token: string }) {
  const [ready, setReady] = useState(false);
  const [problem, setProblem] = useState('');
  const name = useStudioStore((state) => state.project.name);
  const tank = useStudioStore((state) => state.project.tank.name);
  const pins = useStudioStore((state) => state.project.coralPins);
  const growth = useStudioStore((state) => state.showCoralGrowth);
  const showGrowth = useStudioStore((state) => state.setShowCoralGrowth);

  useEffect(() => {
    const controller = new AbortController();
    void readSharedLayout(token, controller.signal).then(({ layout, models }) => {
      if (controller.signal.aborted) return;
      useStudioStore.getState().restoreLayout(layout, models.map(({ asset }) => asset));
      useStudioStore.setState({
        readOnly: true,
        shareModels: Object.fromEntries(models.map(({ asset, model }) => [asset.blobKey, model])),
        overlays: { ...useStudioStore.getState().overlays, clearance: false },
      });
      setReady(true);
    }, (error: unknown) => {
      if (!controller.signal.aborted) setProblem(error instanceof Error ? error.message : 'This layout is unavailable.');
    });
    return () => { controller.abort(); };
  }, [token]);

  return (
    <>
      <header className="app-header">
        <div className="header-inner">
          <div className="brand"><span className="brand-icon"><Waves size={23} /></span> ReefScape</div>
          <span className="shared-label"><Eye size={16} /> Read-only layout</span>
        </div>
      </header>
      <main className="studio shared-studio">
        {ready ? (
          <>
            <div className="studio-title">
              <div><h1>{name}</h1><p>{tank}</p></div>
              {Boolean(pins?.length) && <button className="stability-test" type="button" aria-pressed={growth} onClick={() => showGrowth(!growth)}>Growth spheres</button>}
            </div>
            <StudioViewport />
            {Boolean(pins?.length) && <ul className="shared-zones" aria-label="Coral zones">
              {[...new Set(pins?.map((pin) => pin.zone))].map((key) => <li key={key}><span className="coral-color" style={{ background: coralZones[key].color }} />{coralZones[key].name}</li>)}
            </ul>}
          </>
        ) : problem ? <p role="alert">{problem}</p> : <p role="status">Opening shared reef…</p>}
      </main>
    </>
  );
}
