import { useEffect, useState } from 'react';
import { Alert, ScrollView, Share, StyleSheet, Text, TextInput, View } from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import * as FS from 'expo-file-system/legacy';
import { useApp } from '../state/AppContext.tsx';
import { t } from '../i18n/strings.ts';
import { colors } from '../theme/colors.ts';
import { addDays, diffDays } from '../engine/dates.ts';
import { todayISO } from '../format.ts';
import { validateSettings } from '../data/validate.ts';
import { exportBackup, parseBackup } from '../data/backup.ts';
import type { Settings } from '../data/types.ts';
import { Card, Chip, Label, Value, common, useAlign, useNum } from '../ui/common.tsx';
import { DateField, NumberStepper } from '../ui/DateField.tsx';
import { VERSION_NAME } from '../version.ts';
import { Icon } from '../ui/Icon.tsx';
import { planSummary } from '../share/summary.ts';
import { planIcs } from '../share/ics.ts';
import { shareTextFile } from '../share/files.ts';
import { ensurePermission } from '../notify/schedule.ts';

export function SettingsScreen() {
  const app = useApp();
  const { lang, updater: up, numerals } = app;
  const align = useAlign();
  const n = useNum();
  const [draft, setDraft] = useState<Settings>(
    app.data.settings ?? { startDate: todayISO(), endDate: addDays(todayISO(), 365), stayDays: 15, leaveDays: 15 },
  );

  const [msg, setMsg] = useState('');
  const [denied, setDenied] = useState(false);
  const [restoreText, setRestoreText] = useState('');

  useEffect(() => {
    if (app.data.settings) setDraft(app.data.settings);
  }, [app.data.settings]);

  const errors = validateSettings(draft);
  const save = () => {
    if (errors.length) return setMsg(t(lang, 'invalidDates'));
    app.saveSettings(draft);
    setMsg(t(lang, 'saved'));
  };

  const toggleNotify = async () => {
    if (app.data.notify) {
      app.setNotify(false);
      setDenied(false);
      return;
    }
    const ok = await ensurePermission();
    setDenied(!ok);
    if (ok) app.setNotify(true);
  };

  const sharePlan = async () => {
    if (!app.plan || !app.data.settings) return;
    const text = planSummary(app.data, app.plan, todayISO(), lang);
    await Share.share({ message: text }).catch(() => {});
  };

  const exportCalendar = async () => {
    if (!app.plan) return;
    try {
      await shareTextFile('ajaza.ics', planIcs(app.data, app.plan, lang, todayISO()), 'text/calendar', t(lang, 'exportCal'));
    } catch {
      setMsg(t(lang, 'updateErr'));
    }
  };

  const saveBackupFile = async () => {
    try {
      await shareTextFile('ajaza-backup.json', exportBackup(app.data), 'application/json', t(lang, 'backupFile'));
      app.touchBackup();
    } catch {
      setMsg(t(lang, 'updateErr'));
    }
  };

  const applyRestore = (text: string) => {
    const r = parseBackup(text);
    if (!r.ok) return setMsg(t(lang, 'restoreFail'));
    Alert.alert(t(lang, 'restore'), t(lang, 'restoreConfirm'), [
      { text: t(lang, 'cancel'), style: 'cancel' },
      {
        text: t(lang, 'restore'),
        style: 'destructive',
        onPress: () => {
          app.replaceAll(r.data);
          setRestoreText('');
          setMsg(t(lang, 'restoreOk'));
        },
      },
    ]);
  };

  const restoreFromFile = async () => {
    const picked = await DocumentPicker.getDocumentAsync({ type: '*/*', copyToCacheDirectory: true }).catch(() => null);
    if (!picked || picked.canceled || !picked.assets?.length) return;
    try {
      const text = await FS.readAsStringAsync(picked.assets[0].uri);
      const r = parseBackup(text);
      if (!r.ok) return setMsg(t(lang, 'restoreFailFile'));
      applyRestore(text);
    } catch {
      setMsg(t(lang, 'restoreFailFile'));
    }
  };

  const backupAge = app.data.backupAt ? diffDays(app.data.backupAt, todayISO()) : null;

  return (
    <ScrollView contentContainerStyle={s.body}>
      <Text style={[s.title, align]}>{t(lang, 'settings')}</Text>
      <DateField label={t(lang, 'serviceStart')} value={draft.startDate} onChange={(v) => setDraft({ ...draft, startDate: v })} />
      <DateField label={t(lang, 'serviceEnd')} value={draft.endDate} onChange={(v) => setDraft({ ...draft, endDate: v })} />
      <NumberStepper label={t(lang, 'stayDays')} value={draft.stayDays} onChange={(v) => setDraft({ ...draft, stayDays: v })} />
      <NumberStepper label={t(lang, 'leaveDays')} value={draft.leaveDays} onChange={(v) => setDraft({ ...draft, leaveDays: v })} />
      <NumberStepper
        label={t(lang, 'settingsYearly')}
        value={draft.yearlyLeaveDays ?? 0}
        min={0}
        max={366}
        onChange={(v) => setDraft({ ...draft, yearlyLeaveDays: v > 0 ? v : undefined })}
      />
      <Card>
        <Label>{t(lang, 'language')}</Label>
        <View style={common.row}>
          <Value>{lang === 'ar' ? 'العربية' : 'English'}</Value>
          <Chip label={lang === 'ar' ? 'English' : 'العربية'} onPress={() => app.setLang(lang === 'ar' ? 'en' : 'ar')} />
        </View>
      </Card>
      <Card>
        <Label>{t(lang, 'numerals')}</Label>
        <View style={common.gap}>
          <Chip flex={1} label={t(lang, 'numeralsLatin')} tone={numerals === 'latin' ? colors.leave : undefined} onPress={() => app.setNumerals('latin')} />
          <Chip flex={1} label={t(lang, 'numeralsArabic')} tone={numerals === 'arabic' ? colors.leave : undefined} onPress={() => app.setNumerals('arabic')} />
        </View>
      </Card>
      <Card>
        <Label>{t(lang, 'notifications')}</Label>
        <View style={common.row}>
          <Value>{t(lang, app.data.notify ? 'onLbl' : 'offLbl')}</Value>
          <Chip
            label={t(lang, app.data.notify ? 'offLbl' : 'onLbl')}
            tone={app.data.notify ? colors.leave : undefined}
            onPress={() => void toggleNotify()}
          />
        </View>
        <View style={[common.row, { marginTop: 10 }]}>
          <Value size={14}>{t(lang, 'weeklyPing')}</Value>
          <Chip
            label={t(lang, app.data.weeklyPing ? 'offLbl' : 'onLbl')}
            tone={app.data.weeklyPing ? colors.leave : undefined}
            onPress={() => app.setWeekly(!app.data.weeklyPing)}
          />
        </View>
        {denied ? <Text style={[s.nudge, align]}>{t(lang, 'notifyPerm')}</Text> : null}
      </Card>
      <Chip label={t(lang, 'save')} tone={colors.leave} onPress={save} />
      {msg ? <Text style={[s.msg, align]}>{msg}</Text> : null}

      <Card style={{ marginTop: 14 }}>
        <Label>{t(lang, 'sharePlan')}</Label>
        <View style={common.gap}>
          <Chip
            flex={1}
            label={<View style={common.gap}><Icon name="share" color={colors.text} size={18} /><Text style={s.chipLbl}>{t(lang, 'sharePlan')}</Text></View>}
            onPress={() => void sharePlan()}
          />
          <Chip
            flex={1}
            label={<View style={common.gap}><Icon name="calendar" color={colors.text} size={18} /><Text style={s.chipLbl}>{t(lang, 'exportCal')}</Text></View>}
            onPress={() => void exportCalendar()}
          />
        </View>
      </Card>

      <Card>
        <View style={common.row}>
          <Label>{t(lang, 'backup')}</Label>
          <Text style={s.ver}>
            {t(lang, 'lastBackup')}: {app.data.backupAt ? `${n(backupAge ?? 0)} ${t(lang, 'daysUnit')}` : t(lang, 'neverBacked')}
          </Text>
        </View>
        {backupAge === null || backupAge > 30 ? <Text style={[s.nudge, align]}>{t(lang, 'backupNudge')}</Text> : null}
        <View style={[common.gap, { marginTop: 8 }]}>
          <Chip
            flex={1}
            tone={colors.leave}
            label={<View style={common.gap}><Icon name="file" color={colors.leave} size={18} /><Text style={[s.chipLbl, { color: colors.leave }]}>{t(lang, 'backupFile')}</Text></View>}
            onPress={() => void saveBackupFile()}
          />
          <Chip
            flex={1}
            label={<View style={common.gap}><Icon name="refresh" color={colors.text} size={18} /><Text style={s.chipLbl}>{t(lang, 'restoreFile')}</Text></View>}
            onPress={() => void restoreFromFile()}
          />
        </View>
      </Card>

      <Card>
        <Label>{t(lang, 'restore')}</Label>
        <TextInput
          value={restoreText}
          onChangeText={setRestoreText}
          placeholder={t(lang, 'restoreHint')}
          placeholderTextColor={colors.muted}
          multiline
          style={[s.input, align]}
        />
        <Chip label={t(lang, 'restore')} onPress={() => applyRestore(restoreText)} />
      </Card>

      <Card>
        <View style={common.row}>
          <Value>{t(lang, 'updatesTitle')}</Value>
          <Text style={s.ver}>{t(lang, 'versionLbl')} {VERSION_NAME}</Text>
        </View>
        <Text style={[s.msg, align, { marginBottom: 10 }]}>
          {up.state === 'checking' ? t(lang, 'checking')
            : up.state === 'uptodate' ? t(lang, 'upToDate')
            : up.state === 'error' ? t(lang, up.reason === 'checksum' || up.reason === 'size' ? 'badFile' : up.reason === 'noChecksum' ? 'noChecksum' : 'updateErr')
            : up.state === 'verifying' ? t(lang, 'verifying')
            : up.state === 'downloading' ? `${t(lang, 'downloading')} ${Math.round(up.progress * 100)}%`
            : up.state === 'installing' ? t(lang, 'opening')
            : up.state === 'needPermission' ? t(lang, 'needPermMsg')
            : up.state === 'available' && up.info ? `${t(lang, 'newVersion')} ${up.info.versionName}${up.info.notes ? ' · ' + up.info.notes : ''}`
            : ' '}
        </Text>
        {up.state === 'downloading' ? (
          <View style={s.bar}><View style={[s.barFill, { width: `${Math.round(up.progress * 100)}%` }]} /></View>
        ) : null}
        <View style={common.gap}>
          <Chip flex={1} label={<View style={common.gap}><Icon name="refresh" color={colors.text} size={18} /><Text style={s.chipLbl}>{t(lang, 'checkUpdate')}</Text></View>} onPress={() => void up.check()} />
          {up.state === 'available' ? (
            <Chip flex={1} tone={colors.leave} label={<View style={common.gap}><Icon name="download" color={colors.leave} size={18} /><Text style={[s.chipLbl, { color: colors.leave }]}>{t(lang, 'downloadInstall')}</Text></View>} onPress={() => void up.install()} />
          ) : null}
          {up.state === 'needPermission' ? (
            <>
              <Chip flex={1} tone={colors.stay} label={<View style={common.gap}><Icon name="settings" color={colors.stay} size={18} /><Text style={[s.chipLbl, { color: colors.stay }]}>{t(lang, 'openSettings')}</Text></View>} onPress={() => void up.openInstallSettings()} />
              <Chip flex={1} tone={colors.leave} label={<View style={common.gap}><Icon name="download" color={colors.leave} size={18} /><Text style={[s.chipLbl, { color: colors.leave }]}>{t(lang, 'downloadInstall')}</Text></View>} onPress={() => void up.install()} />
            </>
          ) : null}
        </View>
      </Card>
      <View style={{ height: 20 }} />
    </ScrollView>
  );
}

const s = StyleSheet.create({
  body: { padding: 16, paddingBottom: 100 },
  title: { color: colors.text, fontSize: 22, fontWeight: '700', marginBottom: 12 },
  ver: { color: colors.muted, fontSize: 13 },
  chipLbl: { color: colors.text, fontSize: 14, fontWeight: '700' },
  bar: { height: 8, borderRadius: 4, backgroundColor: colors.surfaceAlt, marginBottom: 10, overflow: 'hidden' },
  barFill: { height: 8, backgroundColor: colors.leave },
  msg: { color: colors.muted, marginTop: 8 },
  nudge: { color: colors.stay, fontSize: 12, marginTop: 4 },
  input: { color: colors.text, backgroundColor: colors.bg, borderRadius: 12, borderWidth: 1, borderColor: colors.borderHi, minHeight: 70, padding: 10, marginBottom: 8 },
});
