import * as SecureStore from 'expo-secure-store';
import type { SupabaseClient } from '@supabase/supabase-js';
import { postPhotoBucket } from './supabase';

const key = 'pending-post-cancellations-v1';
let queueOperation = Promise.resolve();
const processing = new Map<string, Promise<void>>();

type Cancellation = { userId: string; requestId: string };

function serialized<T>(task: () => Promise<T>) {
  const result = queueOperation.then(task);
  queueOperation = result.then(() => {}, () => {});
  return result;
}

export function enqueuePostCancellation(userId: string, requestId: string) {
  return serialized(async () => {
    const raw = await SecureStore.getItemAsync(key);
    const queue: Cancellation[] = raw ? JSON.parse(raw) : [];
    if (!queue.some(item => item.userId === userId && item.requestId === requestId)) {
      queue.push({ userId, requestId });
      await SecureStore.setItemAsync(key, JSON.stringify(queue));
    }
  });
}

export function processPostCancellations(client: SupabaseClient, userId: string) {
  const inFlight = processing.get(userId);
  if (inFlight) return inFlight;
  const task = (async () => {
    const queue = await serialized(async () => {
      const raw = await SecureStore.getItemAsync(key);
      return (raw ? JSON.parse(raw) : []) as Cancellation[];
    });
    const pending = queue.filter(item => item.userId === userId);
    if (!pending.length) return;
    const { data: sessionResult, error: sessionError } = await client.auth.getSession();
    const session = sessionResult.session;
    if (sessionError || !session || session.user.id !== userId) return;
    const completed: Cancellation[] = [];
    for (const item of pending) {
      try {
        const result = await client.rpc('abandon_post_request', { request: item.requestId })
          .setHeader('Authorization', `Bearer ${session.access_token}`);
        if (result.error || !['cancelled', 'published'].includes(result.data ?? '')) continue;
        if (result.data === 'cancelled') {
          const bucket = client.storage.from(postPhotoBucket).setHeader('Authorization', `Bearer ${session.access_token}`);
          const path = `${item.userId}/${item.requestId}.jpg`;
          const removed = await bucket.remove([path]);
          if (removed.error) throw removed.error;
          if (!removed.data.length) {
            const exists = await bucket.exists(path);
            if (exists.data) throw new Error('Draft photo still exists');
          }
        }
      } catch { continue; }
      completed.push(item);
    }
    if (completed.length) await serialized(async () => {
      const raw = await SecureStore.getItemAsync(key);
      const current: Cancellation[] = raw ? JSON.parse(raw) : [];
      const remaining = current.filter(item => !completed.some(done => done.userId === item.userId && done.requestId === item.requestId));
      if (remaining.length) await SecureStore.setItemAsync(key, JSON.stringify(remaining));
      else await SecureStore.deleteItemAsync(key);
    });
  })();
  processing.set(userId, task);
  void task.finally(() => { if (processing.get(userId) === task) processing.delete(userId); }).catch(() => {});
  return task;
}
