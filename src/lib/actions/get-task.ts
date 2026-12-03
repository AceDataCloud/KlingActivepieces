import { createAction, Property } from '@activepieces/pieces-framework';

import { klingAuth } from '../auth';
import { klingClient } from '../common/client';

export const getTask = createAction({
  name: 'get_task',
  displayName: 'Get Kling task',
  description: 'Retrieve one existing task ID. Pending previews are not final video.',
  auth: klingAuth,
  props: {
    taskId: Property.ShortText({
      displayName: 'Task ID',
      description: 'Map the task_id output from Create a video task. Query this same ID until it succeeds or fails.',
      required: true,
    }),
  },
  async run(context) {
    const taskId = context.propsValue.taskId.trim();
    if (!taskId) {
      throw new Error('A task ID is required.');
    }
    const response = await klingClient.post({
      token: context.auth.secret_text,
      path: '/kling/tasks',
      body: { action: 'retrieve', id: taskId },
    });
    return klingClient.normalizeTask({ body: response, taskId });
  },
});
