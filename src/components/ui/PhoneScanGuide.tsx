import { ChevronDown } from 'lucide-react';

export function PhoneScanGuide() {
  return (
    <details className="phone-scan-guide">
      <summary>Scan your own rock for free <ChevronDown size={15} aria-hidden="true" /></summary>
      <ol>
        <li>Capture the rock on a table with <a href="https://scaniverse.com/" target="_blank" rel="noreferrer">Scaniverse</a> on iOS or Android. Polycam and KIRI Engine can also export meshes.</li>
        <li>Export a 3D mesh as GLB or OBJ. For OBJ, keep its material and texture files together.</li>
        <li>Import the files here, trim any table surface, and enter one measured dimension of the rock.</li>
      </ol>
    </details>
  );
}
