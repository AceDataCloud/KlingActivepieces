import { httpClient } from '../secure-http';

async function post({
  token,
  path,
  body,
}: {
  token: string;
  path: '/kling/videos' | '/kling/tasks';
  body: Record<string, unknown>;
}): Promise<unknown> {
  const response = await httpClient.sendRequest<unknown>({
    method: 'POST',
    url: `https://api.acedata.cloud${path}`,
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body,
    retries: 0,
  });
  return response.body;
}

function normalizeTask({ body, taskId }: { body: unknown; taskId: string }): TaskResult {
  const envelope = record(body);
  const returnedTaskId = stringValue(envelope.id) || stringValue(envelope.task_id);
  if (!returnedTaskId || !sameTaskId(returnedTaskId, taskId)) {
    throw new Error('No matching task was returned. Check the original task ID.');
  }
  const payload = parsePayload('response' in envelope ? envelope.response : body);
  const values = record(payload);
  const resultTaskId = stringValue(values.task_id);
  if (resultTaskId && !sameTaskId(resultTaskId, taskId)) {
    throw new Error('The response did not match the requested original task.');
  }
  const envelopeTrace = stringValue(envelope.trace_id);
  const resultTrace = stringValue(values.trace_id);
  if (envelopeTrace && resultTrace && envelopeTrace !== resultTrace) {
    throw new Error('The response did not match the original task trace.');
  }
  const states = collectStates(payload);
  const envelopeState = stringValue(envelope.status) || stringValue(envelope.state);
  if (envelopeState) states.push(envelopeState.toLowerCase());
  const failed = states.some((state) => FAILED_STATES.has(state)) || hasFailure(payload) ||
    envelope.success === false || Boolean(envelope.error);
  const hasFinish = envelope.finished_at !== undefined && envelope.finished_at !== null && envelope.finished_at !== '';
  const completeStates = states.length === 0 || states.every((state) => COMPLETE_STATES.has(state));
  const media = collectMediaUrls(payload);
  const finished = hasFinish && !failed && completeStates && media.length > 0;
  const noFinalMedia = hasFinish && !failed && completeStates && media.length === 0;
  return {
    task_id: taskId,
    status: failed || noFinalMedia ? 'failed' : finished ? 'succeeded' : 'pending',
    success: finished,
    trace_id: resultTrace || envelopeTrace,
    media_urls: finished ? media : [],
    result: finished ? sanitize(payload) : failed ? sanitizeFailure(payload) : {},
  };
}

function taskIdFromSubmission(body: unknown): string {
  const value = record(body);
  const nestedTask = record(value.task);
  return stringValue(value.task_id) || stringValue(nestedTask.id);
}

function parsePayload(value: unknown): unknown {
  if (typeof value !== 'string') {
    return value;
  }
  try {
    return JSON.parse(value);
  } catch {
    return {};
  }
}

function record(value: unknown): Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? Object.fromEntries(Object.entries(value))
    : {};
}

function stringValue(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function sameTaskId(a: string, b: string): boolean {
  const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
  return uuid.test(a) && uuid.test(b) ? a.toLowerCase() === b.toLowerCase() : a === b;
}

function collectStates(value: unknown): string[] {
  if (Array.isArray(value)) {
    return value.flatMap(collectStates);
  }
  if (value === null || typeof value !== 'object') {
    return [];
  }
  const item = record(value);
  return [
    ...['state', 'status'].flatMap((key) => {
      const state = stringValue(item[key]);
      return state ? [state.toLowerCase()] : [];
    }),
    ...['data', 'content', 'task'].flatMap((key) => collectStates(item[key])),
  ];
}

function hasFailure(value: unknown): boolean {
  if (Array.isArray(value)) {
    return value.some(hasFailure);
  }
  if (value === null || typeof value !== 'object') {
    return false;
  }
  const item = record(value);
  return Boolean(item.error) ||
    (item.success === false && !['pending', 'running', 'processing'].includes(stringValue(item.status || item.state).toLowerCase())) ||
    ['data', 'content', 'task'].some((key) => hasFailure(item[key]));
}

function collectMediaUrls(value: unknown): string[] {
  if (Array.isArray(value)) {
    return [...new Set(value.flatMap(collectMediaUrls))];
  }
  if (value === null || typeof value !== 'object') {
    return [];
  }
  const item = record(value);
  const urls = Object.entries(item).flatMap(([key, child]) => {
    if (['video_url', 'file_url', 'url'].includes(key) && typeof child === 'string') {
      return child.startsWith('https://') ? [child] : [];
    }
    return collectMediaUrls(child);
  });
  return [...new Set(urls)];
}

function sanitize(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(sanitize);
  }
  if (value === null || typeof value !== 'object') {
    return value;
  }
  return Object.fromEntries(
    Object.entries(value)
      .filter(([key]) => !SENSITIVE_KEYS.has(key.toLowerCase()) && !SENSITIVE_KEY_PATTERN.test(key))
      .map(([key, child]) => [key, key === 'error' ? 'Task failed; inspect its task or trace ID.' : sanitize(child)]),
  );
}

function sanitizeFailure(value: unknown): Record<string, unknown> {
  const item = record(value);
  return {
    ...(item.success === false ? { success: false } : {}),
    ...(stringValue(item.task_id) ? { task_id: stringValue(item.task_id) } : {}),
    ...(item.error ? { error: 'Task failed; inspect its task or trace ID.' } : {}),
  };
}

export const klingClient = { post, normalizeTask, taskIdFromSubmission };

const COMPLETE_STATES = new Set(['complete', 'completed', 'succeeded', 'succeed', 'success', 'finished']);
const FAILED_STATES = new Set(['failed', 'error', 'cancelled', 'canceled', 'rejected']);
const SENSITIVE_KEYS = new Set([
  'request', 'request_body', 'user_id', 'actor_user_id', 'credential_id', 'authorization_id',
  'application_id', 'api_key', 'access_token', 'refresh_token', 'authorization', 'headers',
  'supplier', 'supplier_id', 'provider_route', 'upstream', 'upstream_model', 'actual_model', 'secret',
]);
const SENSITIVE_KEY_PATTERN = /(^internal(?:_|$)|supplier|upstream|(?:^|_)secret(?:_|$))/i;

export type TaskResult = {
  task_id: string;
  status: 'pending' | 'succeeded' | 'failed';
  success: boolean;
  trace_id: string;
  media_urls: string[];
  result: unknown;
};
