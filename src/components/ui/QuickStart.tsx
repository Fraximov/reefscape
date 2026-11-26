import { X } from 'lucide-react';
import { useState } from 'react';

function useDismissal(id: string) {
  const [dismissed, setDismissed] = useState(() => {
    try { return localStorage.getItem(id) === '1'; }
    catch { return false; }
  });
  function dismiss() {
    setDismissed(true);
    try { localStorage.setItem(id, '1'); } catch { /* The card stays dismissed until reload. */ }
  }
  return { dismissed, dismiss };
}

export function PhoneEditingHint() {
  const phone = useDismissal('reefscape-phone-hint-v1');
  if (phone.dismissed) return null;
  return (
    <aside className="phone-hint" aria-label="Editing on a phone">
      <p>For more room to edit, open ReefScape on a desktop or tablet.</p>
      <button type="button" onClick={phone.dismiss} aria-label="Dismiss phone tip"><X size={17} aria-hidden="true" /></button>
    </aside>
  );
}

export function QuickStart() {
  const tips = useDismissal('reefscape-quick-start-v1');
  if (tips.dismissed) return null;
  return (
    <aside className="quick-start" aria-label="Quick start">
      <div className="quick-start-head">
        <h2>Quick start</h2>
        <button type="button" onClick={tips.dismiss} aria-label="Dismiss quick start"><X size={17} aria-hidden="true" /></button>
      </div>
      <ul>
        <li>Drag to orbit. Scroll or pinch to zoom.</li>
        <li>Select a rock to move (<kbd>G</kbd>) or rotate (<kbd>R</kbd>).</li>
        <li>Press <kbd>D</kbd> to drop the selected rock.</li>
        <li>Import a rock scan as GLB, OBJ or STL.</li>
      </ul>
    </aside>
  );
}
