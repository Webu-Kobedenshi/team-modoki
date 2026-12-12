import { GoogleSignin, isErrorWithCode, isSuccessResponse, statusCodes } from '@react-native-google-signin/google-signin';
import type { Session } from '@supabase/supabase-js';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Platform, ScrollView, StatusBar, StyleSheet, Text, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import PostFeed from './PostFeed';
import { supabase } from './supabase';
import { Action, colors, typography } from './ui';

const webClientId = process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID?.trim();
const canSignIn = Platform.OS === 'android' && Boolean(webClientId && supabase);

if (canSignIn) {
  GoogleSignin.configure({ webClientId });
}

function signInErrorMessage(error: unknown) {
  const code = isErrorWithCode(error) ? error.code : '';
  switch (code) {
    case '10':
    case 'DEVELOPER_ERROR':
      return 'Google ログインの設定が一致していません（コード 10）。ウェブ用クライアント ID と、Android 用クライアントのパッケージ名・APK の SHA-1 を確認してください。';
    case statusCodes.PLAY_SERVICES_NOT_AVAILABLE:
      return 'Google Play 開発者サービスを有効にするか、更新してからお試しください。';
    case '7':
      return 'Google に接続できませんでした（コード 7）。端末の通信を確認して、もう一度お試しください。';
    default:
      return /^[A-Z0-9_-]{1,40}$/.test(code)
        ? `Google ログインに失敗しました（コード ${code}）。`
        : 'Google ログインに失敗しました。もう一度お試しください。';
  }
}

export default function App() {
  return (
    <SafeAreaProvider>
      <SafeAreaView style={styles.screen}>
        <StatusBar barStyle="light-content" />
        <SignInScreen />
      </SafeAreaView>
    </SafeAreaProvider>
  );
}

function SignInScreen() {
  const [session, setSession] = useState<Session | null | undefined>(supabase ? undefined : null);
  const localSignOutConfirmed = useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!supabase) return;
    const { data } = supabase.auth.onAuthStateChange((event, nextSession) => {
      if (event === 'SIGNED_OUT') localSignOutConfirmed.current = true;
      if (event === 'TOKEN_REFRESHED') {
        setSession(current => current && nextSession?.user.id === current.user.id ? nextSession : current);
      }
      if (event === 'INITIAL_SESSION' || event === 'SIGNED_IN' || event === 'SIGNED_OUT') {
        setSession(nextSession);
      }
    });
    return () => data.subscription.unsubscribe();
  }, []);

  async function updateSignIn() {
    if (!supabase) return;
    setBusy(true);
    setError('');
    try {
      if (session) {
        localSignOutConfirmed.current = false;
        try {
          const { error } = await supabase.auth.signOut({ scope: 'local' });
          if (error) throw error;
          setSession(null);
        } catch {
          if (!localSignOutConfirmed.current) {
            setError('ログアウトできませんでした。もう一度お試しください。');
          }
        } finally {
          await GoogleSignin.signOut().catch(() => {});
        }
        return;
      }

      await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
      const result = await GoogleSignin.signIn();
      if (!isSuccessResponse(result)) return;

      const account = result.data.user.email;
      if (!account.toLowerCase().endsWith('@st.kobedenshi.ac.jp')) {
        await GoogleSignin.signOut();
        setError('学校の Google アカウントを選んでください。');
        return;
      }
      const token = result.data.idToken;
      if (!token) {
        setError('Google の認証情報を取得できませんでした。');
        return;
      }
      const { data, error } = await supabase.auth.signInWithIdToken({ provider: 'google', token });
      if (error || !data.session) {
        setError('学内SNSにログインできませんでした。通信と認証設定を確認してください。');
        return;
      }
      setSession(data.session);
    } catch (error) {
      setError(signInErrorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  if (session === undefined) {
    return <ActivityIndicator accessibilityLabel="ログイン状態を確認中" color={colors.accent} style={styles.loading} />;
  }

  if (session && supabase) {
    return <PostFeed key={session.user.id} client={supabase} userId={session.user.id} accessToken={session.access_token}
      busy={busy} error={error} onExit={updateSignIn} />;
  }

  return (
    <ScrollView contentContainerStyle={styles.page}>
      <View style={styles.intro}>
        <Text accessibilityRole="header" style={styles.heading}>team-modoki</Text>
        <Text style={typography.body}>神戸電子の学内SNS</Text>
      </View>
      <View style={styles.signIn}>
        <Text style={typography.note}>学校の Google アカウント（@st.kobedenshi.ac.jp）でログインしてください。</Text>
        <Action
          title={busy ? 'ログイン中…' : 'Google でログイン'}
          disabled={busy || !canSignIn}
          onPress={updateSignIn}
        />
        {!canSignIn && <Text style={typography.note}>この端末では Google ログインを利用できません。</Text>}
        {error !== '' && <Text accessibilityRole="alert" style={typography.error}>{error}</Text>}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  loading: { flex: 1 },
  page: { flexGrow: 1, justifyContent: 'center', padding: 24, gap: 36, width: '100%', maxWidth: 520, alignSelf: 'center' },
  intro: { gap: 8 },
  heading: { color: colors.accent, fontSize: 40, lineHeight: 48, fontWeight: '900', letterSpacing: -1.5 },
  signIn: { gap: 16 },
});
