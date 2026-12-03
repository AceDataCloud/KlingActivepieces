import { createAction, Property } from '@activepieces/pieces-framework';
import { klingAuth } from '../auth';
import { klingClient } from '../common/client';

export const generate = createAction({
  name: 'generate_video',
  displayName: 'Create a video task',
  description: 'Submit one billable request for a five-second 16:9 video in standard mode with kling-v3-turbo. Use Get task to retrieve the result.',
  auth: klingAuth,
  props: {
    prompt: Property.LongText({
      displayName: 'Prompt',
      description: 'Describe the video to create.',
      required: true,
    }),
  },
  async run(context) {
    const prompt = context.propsValue.prompt.trim();
    if (!prompt) throw new Error('Enter a prompt.');
    const response = await klingClient.post({
      token: context.auth.secret_text,
      path: '/kling/videos',
      body: {
        action: "text2video",
        model: "kling-v3-turbo",
        mode: "std",
        duration: 5,
        aspect_ratio: "16:9",
        async: true,
        prompt,
      },
    });
    if (response !== null && typeof response === 'object' && !Array.isArray(response) &&
        ((response as Record<string, unknown>).success === false || (response as Record<string, unknown>).error)) {
      throw new Error('The task was not accepted. Check request history before submitting again.');
    }
    const taskId = klingClient.taskIdFromSubmission(response);
    if (!taskId) throw new Error('No task ID was returned. Check request history before submitting again.');
    return { task_id: taskId, status: 'pending', success: false };
  },
});
