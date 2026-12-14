import * as ImagePicker from 'expo-image-picker';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Alert, BackHandler, Image, KeyboardAvoidingView, Linking, ScrollView,
  StyleSheet, Text, TextInput, View,
} from 'react-native';
import { launchCamera } from './camera';
import { preparePhoto } from './photo';
import { activatePostRequest } from './post-cancellations';
import { Action, colors, typography } from './ui';

export default function PostComposer({ onClose, onPost, recovered, userId, cameraReady }: {
  onClose: (abandonedRequestId?: string) => Promise<void>;
  recovered?: ImagePicker.ImagePickerAsset | 'error';
  onPost: (photo: string, body: string, requestId: string) => Promise<void>;
  userId: string;
  cameraReady: boolean;
}) {
  // shortcut: 下書きは画面内だけに保持し、再起動後の再開が必要になったら永続化する。
  const [photo, setPhoto] = useState<{ uri: string; base64: string }>();
  const [body, setBody] = useState('');
  const [takingPhoto, setTakingPhoto] = useState(false);
  const [settingsRequired, setSettingsRequired] = useState(false);
  const [error, setError] = useState('');
  const submitted = useRef(false);
  const [requestId] = useState(() => `${Date.now()}-${Math.random().toString(36).slice(2)}`);
  const [saving, setSaving] = useState(false);
  const [needsConfirmation, setNeedsConfirmation] = useState(false);
  const cameraOpened = useRef(Boolean(recovered));

  useEffect(() => activatePostRequest(userId, requestId), [requestId, userId]);

  const takePhoto = useCallback(async () => {
    setTakingPhoto(true);
    setError('');
    setSettingsRequired(false);
    try {
      const permission = await ImagePicker.requestCameraPermissionsAsync();
      if (!permission.granted) {
        setError('撮影するにはカメラへのアクセスを許可してください。');
        setSettingsRequired(!permission.canAskAgain);
        return;
      }
      const result = await launchCamera(userId);
      if (result.canceled) return;
      const asset = result.assets[0];
      if (!asset) throw new Error('Camera returned no image');
      try {
        setPhoto(await preparePhoto(asset.uri, asset.width, asset.height));
      } catch {
        setError('写真を送信できるサイズにできませんでした。撮り直してください。');
      }
    } catch {
      setError('カメラを開けませんでした。もう一度お試しください。');
    } finally {
      setTakingPhoto(false);
    }
  }, [userId]);

  useEffect(() => {
    if (cameraOpened.current || !cameraReady) return;
    cameraOpened.current = true;
    void takePhoto();
  }, [cameraReady, takePhoto]);

  useEffect(() => {
    if (!recovered) return;
    setSettingsRequired(false);
    if (recovered === 'error') {
      setTakingPhoto(false);
      setError('撮影結果を復元できませんでした。撮り直してください。');
      return;
    }
    let active = true;
    setTakingPhoto(true);
    void preparePhoto(recovered.uri, recovered.width, recovered.height).then(result => {
      if (active) { setPhoto(result); setError(''); }
    }).catch(() => {
      if (active) setError('撮影結果を復元できませんでした。撮り直してください。');
    }).finally(() => { if (active) setTakingPhoto(false); });
    return () => { active = false; };
  }, [recovered]);

  const close = useCallback(() => {
    if (!photo && !body) {
      void onClose();
      return;
    }
    Alert.alert(
      needsConfirmation ? '一覧に戻りますか？' : '下書きを破棄しますか？',
      needsConfirmation ? '通信が戻ったら投稿結果を確認し、未投稿の写真を削除します。' : '撮影した写真と入力した文章が消えます。',
      [
        { text: 'キャンセル', style: 'cancel' },
        { text: needsConfirmation ? '一覧に戻る' : '破棄する', style: 'destructive', onPress: async () => {
          if (submitted.current) return;
          submitted.current = true;
          setSaving(true);
          try {
            await onClose(needsConfirmation ? requestId : undefined);
          } catch {
            setError('後処理の予約を端末に保存できませんでした。もう一度お試しください。');
            submitted.current = false;
            setSaving(false);
          }
        } },
      ],
    );
  }, [body, needsConfirmation, onClose, photo, requestId]);

  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      if (!takingPhoto && !saving) close();
      return true;
    });
    return () => subscription.remove();
  }, [close, saving, takingPhoto]);

  const caption = body.trim();

  async function submit() {
    if (!photo || !caption || takingPhoto || submitted.current) return;
    submitted.current = true;
    setSaving(true);
    setError('');
    try {
      await onPost(photo.base64, caption, requestId);
    } catch {
      setNeedsConfirmation(true);
      setError('投稿結果を確認できませんでした。同じ内容で再試行できます。');
      submitted.current = false;
      setSaving(false);
    }
  }

  return (
    <KeyboardAvoidingView style={styles.screen} behavior="padding">
      <View style={styles.header}>
        <Text accessibilityRole="header" style={typography.title}>投稿を作成</Text>
        <Action
          tone="secondary"
          title="一覧に戻る"
          disabled={takingPhoto || saving || !cameraReady}
          onPress={close}
        />
      </View>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        {photo && <Image source={{ uri: photo.uri }} style={styles.photo} resizeMode="contain" accessibilityLabel="撮影した写真" />}
        <Action
          tone={photo ? 'secondary' : 'primary'}
          title={takingPhoto ? 'カメラを開いています…' : photo ? '撮り直す' : '写真を撮る'}
          disabled={takingPhoto || saving || needsConfirmation || !cameraReady}
          onPress={takePhoto}
        />
        {error !== '' && <Text accessibilityRole="alert" style={typography.error}>{error}</Text>}
        {settingsRequired && (
          <Action tone="secondary" title="端末の設定を開く" onPress={() => {
            Linking.openSettings().catch(() => setError('端末の設定からカメラを許可してください。'));
          }} />
        )}
        {photo && (
          <View style={styles.field}>
            <Text style={styles.label}>写真に一言</Text>
            <TextInput
              accessibilityLabel="投稿文"
              multiline
              editable={!saving && !needsConfirmation}
              maxLength={1000}
              onChangeText={setBody}
              placeholder="何を撮りましたか？"
              placeholderTextColor={colors.muted}
              style={[typography.body, styles.input]}
              value={body}
            />
          </View>
        )}
      </ScrollView>
      {photo && (
        <View style={styles.footer}>
          <Text style={typography.note}>学校アカウントでログインした利用者に表示されます。</Text>
          <Action title={saving ? '投稿中…' : needsConfirmation ? '再試行' : '投稿する'} disabled={takingPhoto || saving || !caption} onPress={submit} />
        </View>
      )}
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, width: '100%', maxWidth: 680, alignSelf: 'center' },
  header: { padding: 20, gap: 12, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between' },
  content: { paddingHorizontal: 20, paddingBottom: 20, gap: 16 },
  photo: { width: '100%', aspectRatio: 4 / 3, borderRadius: 16, backgroundColor: colors.soft },
  field: { gap: 8 },
  label: { color: colors.ink, fontSize: 15, fontWeight: '700' },
  input: { minHeight: 112, borderWidth: 1, borderColor: colors.line, borderRadius: 12, padding: 12, textAlignVertical: 'top', backgroundColor: colors.paper },
  footer: { gap: 8, padding: 16, borderTopWidth: 1, borderColor: colors.line, backgroundColor: colors.background },
});
