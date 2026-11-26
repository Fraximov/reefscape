export const coralZones = {
  sps: { name: 'SPS High Light', color: '#ffbc83', radius: .045 },
  lps: { name: 'LPS Mid', color: '#d8a5ff', radius: .06 },
  softies: { name: 'Softies / Shade', color: '#79e0cd', radius: .075 },
} as const;

export type CoralZone = keyof typeof coralZones;

export function isCoralZone(value: unknown): value is CoralZone {
  return typeof value === 'string' && Object.hasOwn(coralZones, value);
}
