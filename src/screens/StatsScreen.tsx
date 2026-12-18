import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useApp } from '../state/AppContext.tsx';
import { t } from '../i18n/strings.ts';
import { colors } from '../theme/colors.ts';
import { Card, Label, Value, useAlign, useNum } from '../ui/common.tsx';
import { formatDate, todayISO } from '../format.ts';
import { monthsDays } from '../engine/span.ts';

function Row({ label, value, tone }: { label: string; value: string; tone?: string }) {
  const a = useAlign();
  return (
    <View style={s.row}>
      <Text style={[s.rowLabel, a]}>{label}</Text>
      <Text style={[s.rowValue, a, tone ? { color: tone } : null]}>{value}</Text>
    </View>
  );
}

export function StatsScreen() {
  const { lang, stats, data } = useApp();
  const a = useAlign();
  const n = useNum();
  if (!stats) return <Text style={[s.empty, a]}>{t(lang, 'setupFirst')}</Text>;
  const st = stats;
  const days = t(lang, 'daysUnit');
  const span = monthsDays(todayISO(), data.settings!.endDate);

  return (
    <ScrollView contentContainerStyle={s.body}>
      <Text style={[s.title, a]}>{t(lang, 'stats')}</Text>

      <Card accent={colors.leave}>
        <Label>{t(lang, 'serviceLbl')}</Label>
        <View style={s.bar}>
          <View style={[s.barFill, { width: `${Math.max((st.served / st.total) * 100, 1)}%` }]} />
        </View>
        <Row label={t(lang, 'svcPassed')} value={`${n(st.served)} ${days}`} />
        <Row label={t(lang, 'svcLeft')} value={`${n(st.left)} ${days}`} />
        <Row label={t(lang, 'totalLbl')} value={`${n(st.total)} ${days}`} />
        {span.months > 0 || span.days > 0 ? (
          <Row
            label={t(lang, 'leftLbl')}
            value={`${n(span.months)} ${t(lang, span.months === 1 ? 'monthUnit' : 'monthsUnit')} ${t(lang, 'andWord')} ${n(span.days)} ${days}`}
            tone={colors.leave}
          />
        ) : null}
      </Card>

      <Card accent={colors.stay}>
        <Label>{t(lang, 'leaveStats')}</Label>
        <Row label={t(lang, 'leavesTakenLbl')} value={n(st.leaves)} />
        <Row label={t(lang, 'leaveDaysLbl')} value={`${n(st.leaveDays)} ${days}`} />
        <Row label={t(lang, 'avgLeaveLbl')} value={`${n(st.avgLeave)} ${days}`} />
        <Row label={t(lang, 'longestLeaveLbl')} value={`${n(st.longestLeave)} ${days}`} />
        <Row label={t(lang, 'staysLbl')} value={n(st.stays)} />
        <Row label={t(lang, 'longestStayLbl')} value={`${n(st.longestStay)} ${days}`} />
      </Card>

      <Card>
        <Label>{t(lang, 'byTypeLbl')}</Label>
        <Row label={t(lang, 'normalLeave')} value={`${n(st.byType.normal)} ${days}`} />
        <Row label={t(lang, 'sickLeave')} value={`${n(st.byType.sick)} ${days}`} />
        <Row label={t(lang, 'casualLeave')} value={`${n(st.byType.casual)} ${days}`} />
      </Card>

      <Card>
        <Label>
          {t(lang, 'yearBalanceLbl')} {n(st.year)}
        </Label>
        <Row label={t(lang, 'usedLbl')} value={`${n(st.yearUsed)} ${days}`} tone={colors.stay} />
        {st.yearEntitled === null ? (
          <Text style={[s.hint, a]}>{t(lang, 'setEntitled')}</Text>
        ) : (
          <>
            <Row label={t(lang, 'entitledLbl')} value={`${n(st.yearEntitled)} ${days}`} />
            <Row label={t(lang, 'remainingLbl')} value={`${n(st.yearEntitled - st.yearUsed)} ${days}`} tone={colors.leave} />
          </>
        )}
      </Card>

      <Card>
        <Label>{t(lang, 'passesLbl')}</Label>
        <Row label={t(lang, 'passDaysLbl')} value={`${n(st.passDays)} ${days}`} />
      </Card>

      <Card>
        <Label>{t(lang, 'milestonesLbl')}</Label>
        <Row label={t(lang, 'halfServiceLbl')} value={formatDate(st.halfService, lang)} />
        <Row label={t(lang, 'last100Lbl')} value={formatDate(st.last100, lang)} />
        {st.lastLeaveStart ? <Row label={t(lang, 'lastLeaveLbl')} value={formatDate(st.lastLeaveStart, lang)} /> : null}
      </Card>
      <View style={{ height: 20 }} />
    </ScrollView>
  );
}

const s = StyleSheet.create({
  body: { padding: 16, paddingBottom: 100 },
  title: { color: colors.text, fontSize: 22, fontWeight: '700', marginBottom: 12 },
  empty: { color: colors.muted, padding: 24, fontSize: 16 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 4 },
  rowLabel: { color: colors.muted, fontSize: 14 },
  rowValue: { color: colors.text, fontSize: 15, fontWeight: '700' },
  bar: { height: 8, borderRadius: 4, backgroundColor: colors.surfaceAlt, overflow: 'hidden', marginBottom: 8 },
  barFill: { height: 8, borderRadius: 4, backgroundColor: colors.leave },
  hint: { color: colors.muted, fontSize: 12, marginTop: 4 },
});
