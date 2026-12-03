const test = require('node:test');
const assert = require('node:assert/strict');
const transport = require('../dist/src/lib/secure-http').httpClient;
const piece = require('../dist/src').kling;
const client = require('../dist/src/lib/common/client').klingClient;
const expected = {"action": "text2video", "model": "kling-v3-turbo", "mode": "std", "duration": 5, "aspect_ratio": "16:9", "async": true};

test('two native actions, a service theme, and a channel-specific connection', () => {
  const view = piece.metadata();
  assert.equal(view.displayName, 'Kling');
  assert.equal(view.logoUrl, 'https://cdn.acedata.cloud/qpbbbb.jpg');
  assert.deepEqual(Object.keys(view.actions).sort(), ['generate_video', 'get_task'].sort());
  assert.match(JSON.stringify(view.auth), /utm_source=activepieces/);
});

test('creation sends one asynchronous request then lookup retrieves that exact task', async (t) => {
  const calls = [];
  t.mock.method(transport, 'sendRequest', async (request) => {
    calls.push(request);
    if (calls.length === 1) return { body: { task_id: 'sample-task' } };
    return { body: { id: 'sample-task', finished_at: '2026-01-01T00:00:00Z', response: {
      success: true, data: [{ video_url: 'https://example.com/asset' }]
    } } };
  });
  const auth = { secret_text: 'offline-fixture' };
  const submission = await piece.actions().generate_video.run({ auth, propsValue: { prompt: '  A quiet lake  ' } });
  assert.equal(submission.task_id, 'sample-task');
  assert.equal(calls[0].url, 'https://api.acedata.cloud/kling/videos');
  assert.equal(calls[0].retries, 0);
  assert.deepEqual(calls[0].body, { ...expected, prompt: 'A quiet lake' });
  assert.equal(calls[0].headers.Authorization, 'Bearer offline-fixture');
  const result = await piece.actions().get_task.run({ auth, propsValue: { taskId: submission.task_id } });
  assert.equal(calls.length, 2);
  assert.equal(calls[1].url, 'https://api.acedata.cloud/kling/tasks');
  assert.deepEqual(calls[1].body, { action: 'retrieve', id: submission.task_id });
  assert.equal(result.status, 'succeeded');
  assert.deepEqual(result.media_urls, ['https://example.com/asset']);
});

test('pending previews are not final, errors stay failed, and mismatched IDs reject', () => {
  const taskId = 'sample-task';
  const pending = client.normalizeTask({ taskId, body: { id: taskId, finished_at: null,
    response: { data: [{ video_url: 'https://example.com/preview' }] } } });
  assert.equal(pending.status, 'pending');
  assert.deepEqual(pending.media_urls, []);
  const failed = client.normalizeTask({ taskId, body: { id: taskId, status: 'failed',
    response: {success:false, error:'unavailable'} } });
  assert.equal(failed.status, 'failed');
  assert.throws(() => client.normalizeTask({ taskId, body: { id: 'wrong' } }), /No matching task/);
});

test('an empty prompt is rejected before any request', async () => {
  await assert.rejects(piece.actions().generate_video.run({ auth: { secret_text: 'offline-fixture' }, propsValue: { prompt: ' ' } }), /Enter a prompt/);
});


test('an explicitly rejected submission is not accepted even if it includes a task ID', async (t) => {
  const send = t.mock.method(transport, 'sendRequest', async () => ({ body: { success: false, error: 'private', task_id: 'uncertain' } }));
  await assert.rejects(piece.actions().generate_video.run({ auth: { secret_text: 'offline-fixture' }, propsValue: { prompt: 'A lake' } }), /not accepted/);
  assert.equal(send.mock.callCount(), 1);
});
