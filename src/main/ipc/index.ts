import { registerSetupHandlers } from './setup-handlers.js';
import { registerRepoHandlers } from './repo-handlers.js';

export function registerAllHandlers(): void {
  registerSetupHandlers();
  registerRepoHandlers();
  // workspace handlers — registered in later task
  // terminal handlers — registered in later task
  // diff handlers — registered in later task
  // comment handlers — registered in later task
  // pr handlers — registered in later task
  // utility handlers — registered in later task
}
