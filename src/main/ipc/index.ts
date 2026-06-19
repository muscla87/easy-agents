import { registerSetupHandlers } from './setup-handlers.js';
import { registerRepoHandlers } from './repo-handlers.js';
import { registerWorkspaceHandlers } from './workspace-handlers.js';

export function registerAllHandlers(): void {
  registerSetupHandlers();
  registerRepoHandlers();
  registerWorkspaceHandlers();
  // terminal handlers — registered in later task
  // diff handlers — registered in later task
  // comment handlers — registered in later task
  // pr handlers — registered in later task
  // utility handlers — registered in later task
}
