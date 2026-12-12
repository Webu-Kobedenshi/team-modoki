import 'react-native-url-polyfill/auto';
import { createClient } from '@supabase/supabase-js';

const url = process.env.EXPO_PUBLIC_SUPABASE_URL?.trim();
const key = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim();

export const supabase = url && key ? createClient(url, key, {
  auth: { persistSession: false, detectSessionInUrl: false },
}) : null;

export const postPhotoBucket = 'post-photos';

export function postPhotoUrl(path: string) {
  return new URL(`/storage/v1/object/authenticated/${postPhotoBucket}/${path}`, url).toString();
}
