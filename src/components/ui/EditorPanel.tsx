import { ChevronDown } from 'lucide-react';
import { useId, useState } from 'react';
import type { ReactNode } from 'react';

export function EditorPanel({ label, area, children, below }: {
  label: string; area: 'library' | 'inspector'; children: ReactNode; below?: ReactNode;
}) {
  const id = useId();
  const [open, setOpen] = useState(() => !matchMedia('(max-width: 820px)').matches);
  return (
    <div className={`editor-panel editor-${area}`} data-collapsed={!open || undefined}>
      <button type="button" className="editor-panel-toggle" aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)}>
        {label}<ChevronDown size={17} aria-hidden="true" />
      </button>
      <div id={id} className="editor-panel-content">{children}</div>
      {below}
    </div>
  );
}
