import { Pressable, StyleSheet, Text } from 'react-native';

export const colors = {
  background: '#15142C',
  paper: '#242244',
  ink: '#FAF8FF',
  muted: '#C8C4E2',
  accent: '#F3FF91',
  soft: '#302D52',
  line: '#514D77',
  danger: '#FFADB9',
};

export const typography = StyleSheet.create({
  title: { color: colors.ink, fontSize: 30, lineHeight: 37, fontWeight: '800' },
  body: { color: colors.ink, fontSize: 16, lineHeight: 24 },
  note: { color: colors.muted, fontSize: 14, lineHeight: 21 },
  error: { color: colors.danger, fontSize: 14, lineHeight: 21 },
});

export function Action({ title, onPress, disabled = false, tone = 'primary' }: {
  title: string;
  onPress: () => void;
  disabled?: boolean;
  tone?: 'primary' | 'secondary' | 'danger';
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.action,
        styles[tone],
        (disabled || pressed) && styles.dimmed,
      ]}
    >
      <Text style={[styles.label, tone === 'primary' && styles.light, tone === 'danger' && styles.dangerLabel]}>
        {title}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  action: { minHeight: 48, justifyContent: 'center', paddingHorizontal: 16, paddingVertical: 10, borderRadius: 16 },
  primary: { backgroundColor: colors.accent },
  secondary: { backgroundColor: colors.paper, borderWidth: 1, borderColor: colors.line },
  danger: { backgroundColor: colors.paper },
  dimmed: { opacity: 0.58 },
  label: { color: colors.ink, textAlign: 'center', fontSize: 15, fontWeight: '700' },
  light: { color: colors.background },
  dangerLabel: { color: colors.danger },
});
