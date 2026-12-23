// Installable app: service worker, install button, updates. Does nothing where the page may not register a worker.
import { G } from '../core/ctx.js';
export const pwa = { canInstall: false, update() {} };
export function init() {
  G.pwa = pwa;
}
