import { createPiece } from '@activepieces/pieces-framework';
import { klingAuth } from './lib/auth';
import { generate } from './lib/actions/generate';
import { getTask } from './lib/actions/get-task';

export const kling = createPiece({
  displayName: 'Kling',
  description: 'Create video tasks with Kling and retrieve their results through Ace Data Cloud.',
  logoUrl: 'https://cdn.acedata.cloud/qpbbbb.jpg',
  authors: ['Ace Data Cloud'],
  minimumSupportedRelease: '0.92.2',
  auth: klingAuth,
  actions: [generate, getTask],
  triggers: [],
});
