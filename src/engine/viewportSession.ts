import type { Group, Scene, WebGLRenderer } from 'three';

export const viewportSession = {
  rocks: new Map<string, Group>(),
  renderer: null as WebGLRenderer | null,
  scene: null as Scene | null,
};
