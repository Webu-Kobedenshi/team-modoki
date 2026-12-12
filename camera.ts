import * as ImagePicker from 'expo-image-picker';
import * as SecureStore from 'expo-secure-store';

const ownerKey = 'pending-camera-owner-v1';
let ownerOperation = Promise.resolve();

function withOwner<T>(task: () => Promise<T>) {
  const result = ownerOperation.then(task);
  ownerOperation = result.then(() => {}, () => {});
  return result;
}

export async function launchCamera(userId: string) {
  const marker = `${userId}:${Date.now()}:${Math.random()}`;
  await withOwner(async () => {
    // A new capture supersedes any older native result.
    await ImagePicker.getPendingResultAsync();
    await SecureStore.setItemAsync(ownerKey, marker);
  });
  try {
    return await ImagePicker.launchCameraAsync({ mediaTypes: ['images'] });
  } finally {
    await withOwner(async () => {
      if (await SecureStore.getItemAsync(ownerKey) === marker) {
        await SecureStore.deleteItemAsync(ownerKey);
      }
    }).catch(() => {});
  }
}

export function recoverCamera(userId: string) {
  return withOwner(async () => {
    const owner = await SecureStore.getItemAsync(ownerKey).catch(() => null);
    const result = await ImagePicker.getPendingResultAsync();
    if (!result) return;
    if (owner) await SecureStore.deleteItemAsync(ownerKey);
    if (owner?.split(':', 1)[0] !== userId) return;
    if ('code' in result) return 'error' as const;
    if (!result.canceled) return result.assets[0] ?? 'error';
  });
}
