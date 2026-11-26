import { Color, MathUtils } from 'three';

const daylight = new Color('#f2f7ff');
const blueWhite = new Color('#b0c6ff');
const actinic = new Color('#6c91ff');

// The fixture's slider previews reef LED spectrum with a cool blue bias.
export function kelvinToColor(kelvin: number) {
  const t = MathUtils.clamp((kelvin - 10_000) / 10_000, 0, 1);
  return t < .5
    ? daylight.clone().lerp(blueWhite, t * 2)
    : blueWhite.clone().lerp(actinic, (t - .5) * 2);
}
