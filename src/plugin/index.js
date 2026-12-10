import { applyPlugin } from './src/plugin.js';

export const name = '@local/dsh-desktop-pet';
export const inject = ['webServer'];

export function apply(ctx, config) {
  return applyPlugin(ctx, config);
}
