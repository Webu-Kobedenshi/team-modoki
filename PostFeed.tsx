import type { SupabaseClient } from '@supabase/supabase-js';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Alert, Animated, FlatList, Image, Pressable, StyleSheet, Text, View } from 'react-native';
import PostComposer from './PostComposer';
import { Action, colors, typography } from './ui';

type Post = {
  id: string;
  author_id: string;
  photo: string;
  body: string;
  created_at: string;
  post_likes: { user_id: string }[];
};

export default function PostFeed({ client, userId, busy, error, onExit }: {
  client: SupabaseClient;
  userId: string;
  busy: boolean;
  error: string;
  onExit: () => void;
}) {
  const [posts, setPosts] = useState<Post[]>([]);
  const [composing, setComposing] = useState(false);
  const [reduceMotion, setReduceMotion] = useState(true);
  const [loading, setLoading] = useState(true);
  const [feedError, setFeedError] = useState('');
  const [hasMore, setHasMore] = useState(false);
  const [mutating, setMutating] = useState(false);
  const operation = useRef(false);

  const load = useCallback(async (last?: Post) => {
    if (operation.current) return;
    operation.current = true;
    setLoading(true);
    setFeedError('');
    try {
      let query = client.from('posts')
        .select('id, author_id, photo, body, created_at, post_likes(user_id)')
        .order('created_at', { ascending: false })
        .order('id', { ascending: false })
        .limit(10);
      if (last) query = query.or(`created_at.lt.${last.created_at},and(created_at.eq.${last.created_at},id.lt.${last.id})`);
      const { data, error } = await query.returns<Post[]>();
      if (error) throw error;
      setHasMore(data.length === 10);
      setPosts(current => last ? [...current, ...data] : data);
    } catch {
      setFeedError('投稿一覧を更新できませんでした。もう一度お試しください。');
    } finally {
      operation.current = false;
      setLoading(false);
    }
  }, [client]);

  useEffect(() => {
    void load();
  }, [load]);

  async function mutate(task: () => Promise<void>, message: string) {
    if (operation.current) return;
    operation.current = true;
    setMutating(true);
    setFeedError('');
    try {
      await task();
    } catch {
      setFeedError(message);
    } finally {
      operation.current = false;
      setMutating(false);
    }
  }

  useEffect(() => {
    let active = true;
    AccessibilityInfo.isReduceMotionEnabled().then(enabled => {
      if (active) setReduceMotion(enabled);
    }).catch(() => {});
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduceMotion);
    return () => {
      active = false;
      subscription.remove();
    };
  }, []);

  async function addPost(photo: string, body: string, requestId: string) {
    const write = await client.from('posts').upsert({ photo, body, request_id: requestId }, {
      onConflict: 'author_id,request_id', ignoreDuplicates: true,
    });
    if (write.error) throw write.error;
    const { data, error } = await client.from('posts').select('id, author_id, photo, body, created_at')
      .eq('author_id', userId).eq('request_id', requestId).single();
    if (error) throw error;
    setPosts(current => [{ ...data, post_likes: [] }, ...current.filter(post => post.id !== data.id)]);
    setComposing(false);
  }

  function deletePost(id: string) {
    Alert.alert('投稿を削除しますか？', 'この投稿が学内の一覧から消えます。', [
      { text: 'キャンセル', style: 'cancel' },
      { text: '削除する', style: 'destructive', onPress: () => void mutate(async () => {
        const { error } = await client.from('posts').delete().eq('id', id).eq('author_id', userId);
        if (error) throw error;
        setPosts(current => current.filter(post => post.id !== id));
      }, '投稿を削除できませんでした。') },
    ]);
  }

  function toggleLike(post: Post, liked: boolean) {
    void mutate(async () => {
      const result = liked
        ? await client.from('post_likes').delete().eq('post_id', post.id).eq('user_id', userId)
        : await client.from('post_likes').upsert({ post_id: post.id }, { onConflict: 'post_id,user_id', ignoreDuplicates: true });
      if (result.error) throw result.error;
      setPosts(current => current.map(item => item.id === post.id ? {
        ...item,
        post_likes: liked
          ? item.post_likes.filter(like => like.user_id !== userId)
          : [...item.post_likes, { user_id: userId }],
      } : item));
    }, 'いいねを更新できませんでした。');
  }

  if (composing) return <PostComposer onClose={() => setComposing(false)} onPost={addPost} />;

  return (
    <View style={styles.screen}>
      <View style={styles.header}>
        <Text accessibilityRole="header" style={styles.title}>投稿一覧</Text>
        <Action tone="secondary" title={busy ? 'ログアウト中…' : 'ログアウト'} disabled={busy} onPress={onExit} />
      </View>
      {(error || feedError) !== '' && <Text accessibilityRole="alert" style={[typography.error, styles.error]}>{error || feedError}</Text>}
      <FlatList
        data={posts}
        refreshing={loading}
        onRefresh={() => void load()}
        ListFooterComponent={hasMore ? <Action tone="secondary" title="以前の投稿を表示" disabled={loading || mutating} onPress={() => void load(posts.at(-1))} /> : undefined}
        keyExtractor={post => String(post.id)}
        contentContainerStyle={styles.list}
        ListEmptyComponent={loading || feedError ? undefined :
          <View style={styles.empty}>
            <Text style={styles.emptyTitle}>まだ投稿がありません</Text>
            <Text style={typography.note}>下のカメラから写真を撮って投稿できます。</Text>
          </View>
        }
        renderItem={({ item }) => {
          const liked = item.post_likes.some(like => like.user_id === userId);
          return (
            <View style={styles.post}>
              <View style={styles.photoFrame}>
                <Image source={{ uri: `data:image/jpeg;base64,${item.photo}` }} style={styles.photo} resizeMode="contain" accessibilityLabel="投稿写真" />
                <Text style={styles.time}>{new Date(item.created_at).toLocaleTimeString('ja-JP', { hour: '2-digit', minute: '2-digit' })}</Text>
              </View>
              <View style={styles.postBody}>
                <Text style={typography.body}>{item.body}</Text>
                <View style={styles.actions}>
                  <LikeButton
                    liked={liked}
                    count={item.post_likes.length}
                    disabled={busy || loading || mutating}
                    reduceMotion={reduceMotion}
                    onPress={() => toggleLike(item, liked)}
                  />
                  {item.author_id === userId && (
                    <Action tone="danger" title="削除" disabled={busy || loading || mutating} onPress={() => deletePost(item.id)} />
                  )}
                </View>
              </View>
            </View>
          );
        }}
      />
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="写真を撮って投稿"
        accessibilityState={{ disabled: busy || loading || mutating }}
        disabled={busy || loading || mutating}
        onPress={() => setComposing(true)}
        style={({ pressed }) => [styles.camera, (busy || pressed) && styles.cameraDimmed]}
      >
        <View style={styles.cameraGlyph} importantForAccessibility="no-hide-descendants">
          <View style={styles.cameraLens} />
        </View>
        <Text style={styles.cameraLabel}>撮る</Text>
      </Pressable>
    </View>
  );
}

function LikeButton({ liked, count, disabled, reduceMotion, onPress }: {
  liked: boolean;
  count: number;
  disabled: boolean;
  reduceMotion: boolean;
  onPress: () => void;
}) {
  const [scale] = useState(() => new Animated.Value(1));

  function toggle() {
    onPress();
    scale.stopAnimation();
    scale.setValue(1);
    if (liked || reduceMotion) return;
    Animated.sequence([
      Animated.timing(scale, { toValue: 1.28, duration: 100, useNativeDriver: true }),
      Animated.timing(scale, { toValue: 1, duration: 140, useNativeDriver: true }),
    ]).start();
  }

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${liked ? 'いいねを取り消す' : 'いいね'}、${count}件`}
      accessibilityState={{ disabled, selected: liked }}
      disabled={disabled}
      onPress={toggle}
      style={({ pressed }) => [styles.like, pressed && styles.cameraDimmed]}
    >
      <Animated.Text style={[styles.heart, liked && styles.liked, { transform: [{ scale }] }]}>
        {liked ? '♥' : '♡'}
      </Animated.Text>
      <Text style={typography.note}>{count}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, width: '100%', maxWidth: 680, alignSelf: 'center' },
  header: { paddingHorizontal: 16, paddingVertical: 8, gap: 8, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between' },
  title: { color: colors.ink, fontSize: 22, fontWeight: '800' },
  error: { marginHorizontal: 20, marginBottom: 12 },
  list: { flexGrow: 1, paddingHorizontal: 12, paddingBottom: 100, gap: 16 },
  empty: { flex: 1, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 24, gap: 8 },
  emptyTitle: { color: colors.ink, fontSize: 21, fontWeight: '800', textAlign: 'center' },
  post: { borderBottomWidth: StyleSheet.hairlineWidth, borderColor: colors.line },
  photoFrame: { overflow: 'hidden', borderRadius: 18, backgroundColor: colors.soft },
  photo: { width: '100%', aspectRatio: 4 / 3 },
  time: { position: 'absolute', top: 10, left: 10, paddingHorizontal: 9, paddingVertical: 4,
    backgroundColor: '#15142C', borderRadius: 8, color: colors.ink, fontSize: 15, fontWeight: '800' },
  postBody: { paddingHorizontal: 8, paddingVertical: 14, gap: 12 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', gap: 8 },
  like: { minHeight: 48, minWidth: 64, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 8, gap: 8 },
  heart: { color: colors.ink, fontSize: 29 },
  liked: { color: colors.danger },
  camera: { position: 'absolute', bottom: 16, alignSelf: 'center', minWidth: 96, minHeight: 64, paddingHorizontal: 16,
    paddingVertical: 10, flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center',
    backgroundColor: colors.accent, borderRadius: 32, borderWidth: 2, borderColor: colors.background },
  cameraGlyph: { width: 24, height: 18, borderRadius: 5, borderWidth: 2, borderColor: colors.background,
    alignItems: 'center', justifyContent: 'center' },
  cameraLens: { width: 9, height: 9, borderWidth: 2, borderRadius: 5, borderColor: colors.background },
  cameraLabel: { color: colors.background, fontSize: 16, fontWeight: '800' },
  cameraDimmed: { opacity: 0.7 },
});
