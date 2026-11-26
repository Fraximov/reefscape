import { Box, Droplets, Layers, Magnet, X } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { estimateBuild, gearLinkDisclosure, gearRecommendations } from '../../data/gearRecommendations';
import { getStarterRock } from '../../data/starterRocks';
import { useStudioStore } from '../../store/useStudioStore';

const display = new Intl.NumberFormat('en', { maximumFractionDigits: 1 });

function GearItem({ item }: { item: { label: string; url: string } }) {
  return item.url
    ? <a href={item.url} target="_blank" rel="noreferrer sponsored">{item.label}</a>
    : <span>{item.label}</span>;
}

export default function BuildChecklistDrawer({ close }: { close: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const project = useStudioStore((state) => state.project);
  const assets = useStudioStore((state) => state.importedRocks);
  const review = useStudioStore((state) => state.activeStabilityReview());
  const estimate = estimateBuild(project.tank, project.placedRocks,
    (id) => (getStarterRock(id) ?? assets.find((asset) => asset.id === id))?.dimensionsMm,
    review?.result.flags.map(({ id }) => id) ?? []);
  const [light, dense] = estimate.rockPounds;
  const gear = gearRecommendations;

  useEffect(() => {
    const drawer = dialog.current;
    drawer?.showModal();
    return () => drawer?.close();
  }, []);

  return (
    <dialog ref={dialog} className="calibration-dialog build-checklist" aria-labelledby="build-checklist-title"
      onCancel={(event) => { event.preventDefault(); close(); }}>
      <header className="calibration-header">
        <div><h2 id="build-checklist-title">Build materials & gear</h2><p>{project.tank.name}</p></div>
        <button type="button" aria-label="Close build checklist" onClick={close}><X size={19} aria-hidden="true" /></button>
      </header>
      <div className="checklist-body">
        <section>
          <h3><Droplets size={17} aria-hidden="true" /> Display water</h3>
          <strong>{display.format(estimate.gallons)} US gal · {display.format(estimate.liters)} L</strong>
          <p>Estimates the fill above the sand, excluding the overflow and before rock displacement.</p>
        </section>
        <section>
          <h3><Box size={17} aria-hidden="true" /> <GearItem item={gear.rock} /></h3>
          <dl>
            <div><dt>Minimalist · 0.7 lb/gal</dt><dd>{display.format(light)} lb · {display.format(light * .45359237)} kg</dd></div>
            <div><dt>Traditional · 1.1 lb/gal</dt><dd>{display.format(dense)} lb · {display.format(dense * .45359237)} kg</dd></div>
          </dl>
        </section>
        <section>
          <h3><Layers size={17} aria-hidden="true" /> Rock bonding</h3>
          <strong>{estimate.bondPoints} potential {estimate.bondPoints === 1 ? 'bond point' : 'bond points'}</strong>
          <p>Based on {estimate.placedCount} visible rocks, estimated contact and the current stability test.</p>
          <p><GearItem item={gear.gel} /> for small joints · <GearItem item={gear.mortar} /> for larger joints.</p>
        </section>
        <section>
          <h3><Magnet size={17} aria-hidden="true" /> <GearItem item={gear.scraper} /></h3>
          <p>Choose a scraper rated for at least <strong>{display.format(estimate.glassMm)} mm</strong> glass.</p>
        </section>
      </div>
      <footer className="checklist-disclosure">{gearLinkDisclosure}</footer>
    </dialog>
  );
}
