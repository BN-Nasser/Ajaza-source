import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View, type StyleProp, type TextStyle, type ViewStyle } from 'react-native';
import { colors } from '../theme/colors.ts';
import { useApp } from '../state/AppContext.tsx';
import { num } from '../num.ts';

export function useAlign(): TextStyle {
  const { lang } = useApp();
  return { textAlign: lang === 'ar' ? 'right' : 'left', writingDirection: lang === 'ar' ? 'rtl' : 'ltr' };
}

/** Digits for display, following the user's numerals choice. */
export function useNum(): (v: number | string) => string {
  const { numerals } = useApp();
  return (v) => num(v, numerals);
}

export function Card({ children, accent, style }: { children: ReactNode; accent?: string; style?: StyleProp<ViewStyle> }) {
  return <View style={[s.card, accent ? { borderStartColor: accent, borderStartWidth: 3 } : null, style]}>{children}</View>;
}

/** The small quiet line above a block of numbers. */
export function SectionTitle({ children }: { children: ReactNode }) {
  const { lang } = useApp();
  const a = useAlign();
  return <Text style={[s.section, a, lang === 'en' ? { letterSpacing: 0.6 } : null]}>{children}</Text>;
}

export function Label({ children }: { children: ReactNode }) {
  const a = useAlign();
  return <Text style={[s.label, a]}>{children}</Text>;
}

export function Value({ children, size = 18, color = colors.text }: { children: ReactNode; size?: number; color?: string }) {
  const a = useAlign();
  return <Text style={[s.value, a, { fontSize: size, color }]}>{children}</Text>;
}

export function Chip({ label, onPress, tone, flex }: { label: ReactNode; onPress?: () => void; tone?: string; flex?: number }) {
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        s.chip,
        flex ? { flex } : null,
        tone ? { borderColor: tone, backgroundColor: tone + '22' } : null,
        pressed ? { opacity: 0.6 } : null,
      ]}
    >
      {typeof label === 'string' ? <Text style={[s.chipText, tone ? { color: tone } : null]}>{label}</Text> : label}
    </Pressable>
  );
}

/** A slim progress track with a soft lit fill. `value` is 0..1. */
export function Bar({ value, color, height = 10, track = colors.surfaceAlt }: { value: number; color: string; height?: number; track?: string }) {
  const v = Math.max(0, Math.min(1, Number.isFinite(value) ? value : 0));
  return (
    <View style={{ height, borderRadius: height / 2, backgroundColor: track, overflow: 'hidden' }}>
      <View
        style={{
          width: `${v > 0 ? Math.max(v * 100, 1.5) : 0}%`,
          height: '100%',
          borderRadius: height / 2,
          backgroundColor: color,
          shadowColor: color,
          shadowOpacity: 0.7,
          shadowRadius: 6,
          shadowOffset: { width: 0, height: 0 },
        }}
      />
    </View>
  );
}

export function Divider() {
  return <View style={s.divider} />;
}

export const common = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  gap: { flexDirection: 'row', alignItems: 'center', gap: 8 },
});

const s = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: 20,
    padding: 16,
    marginBottom: 12,
    shadowColor: '#000000',
    shadowOpacity: 0.28,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 6 },
    elevation: 2,
  },
  section: { color: colors.muted, fontSize: 12, fontWeight: '700' },
  label: { color: colors.muted, fontSize: 13, marginBottom: 6 },
  value: { fontWeight: '700' },
  divider: { height: 1, backgroundColor: colors.border, marginVertical: 12 },
  chip: {
    backgroundColor: colors.bg,
    borderColor: colors.borderHi,
    borderWidth: 1,
    borderRadius: 14,
    paddingVertical: 10,
    paddingHorizontal: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chipText: { color: colors.text, fontSize: 15, fontWeight: '700' },
});
