const test = require('node:test');
const assert = require('node:assert/strict');
const { klingClient } = require('../dist/src/lib/common/client.js');
const { getTask } = require('../dist/src/lib/actions/get-task.js');

const original = 'original-task';
const preview = 'https://example.test/preview.mp4';
const final = 'https://example.test/final.mp4';

test('original task lookup uses the documented retrieve action', async (t) => {
  const post = t.mock.method(klingClient, 'post', async () => ({ id: original }));
  const result = await getTask.run({ auth: { secret_text: 'fixture' }, propsValue: { taskId: original } });
  assert.deepEqual(post.mock.calls[0].arguments[0].body, { action: 'retrieve', id: original });
  assert.equal(result.status, 'pending');
});

test('unfinished previews and completed records without final media never report success', () => {
  for (const body of [
    { id: original, finished_at: null, response: { success: true, video_url: preview } },
    { id: original, response: { status: 'succeeded', video_url: preview } },
    { id: original, status: 'pending', finished_at: 1, response: { success: true, video_url: preview } },
  ]) {
    const result = klingClient.normalizeTask({ taskId: original, body });
    assert.equal(result.status, 'pending');
    assert.deepEqual(result.media_urls, []);
    assert.deepEqual(result.result, {});
    assert.doesNotMatch(JSON.stringify(result), /preview/);
  }
  const empty = klingClient.normalizeTask({ taskId: original, body: { id: original, finished_at: 1, response: { success: true, data: [] } } });
  assert.equal(empty.status, 'failed');
  assert.equal(empty.success, false);
});

test('completion belongs to the original task and trace', () => {
  const completed = klingClient.normalizeTask({ taskId: original, body: { id: original, trace_id: 'trace', finished_at: 1,
    response: { success: true, task_id: original, trace_id: 'trace', data: [{ video_url: final }] } } });
  assert.equal(completed.status, 'succeeded');
  assert.deepEqual(completed.media_urls, [final]);
  for (const body of [ {}, { id: 'different' }, { id: original, response: { task_id: 'different' } },
    { id: original, trace_id: 'one', response: { trace_id: 'two' } } ]) {
    assert.throws(() => klingClient.normalizeTask({ taskId: original, body }), /matching task|original task|task trace/);
  }
  const failed = klingClient.normalizeTask({ taskId: original, body: { id: original, finished_at: 1,
    response: { success: false, error: 'private detail', video_url: preview } } });
  assert.equal(failed.status, 'failed');
  assert.doesNotMatch(JSON.stringify(failed), /private detail|preview/);
});
