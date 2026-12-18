import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { applyUpdate, type ApplyResult } from './apk.ts';
import { androidPlatform } from './platform.ts';
import { fetchLatest, isNewer, type UpdateInfo } from './check.ts';
import { MANIFEST_URL, VERSION_CODE } from '../version.ts';

export type UpdateState = 'idle' | 'checking' | 'uptodate' | 'available' | 'downloading' | 'verifying' | 'installing' | 'needPermission' | 'error';

/** Checks the release manifest, downloads the APK in the app, verifies its SHA-256, then opens Android's installer. */
export function useUpdater(autoCheck = true) {
  const [state, setState] = useState<UpdateState>('idle');
  const [info, setInfo] = useState<UpdateInfo | null>(null);
  const [progress, setProgress] = useState(0);
  const [reason, setReason] = useState<Exclude<ApplyResult, { ok: true }>['reason'] | null>(null);

  const checkedAt = useRef(0);

  const check = useCallback(async () => {
    checkedAt.current = Date.now();
    setState('checking');
    const latest = await fetchLatest(MANIFEST_URL);
    if (!latest) return setState('error');
    setInfo(latest);
    setState(isNewer(latest, VERSION_CODE) ? 'available' : 'uptodate');
  }, []);

  useEffect(() => {
    if (autoCheck) void check();
  }, [autoCheck, check]);

  // A release published while the app sat open should still reach him: re-check on the way back in.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (st) => {
      if (st === 'active' && Date.now() - checkedAt.current > 6 * 3600 * 1000) void check();
    });
    return () => sub.remove();
  }, [check]);

  const install = useCallback(async () => {
    if (!info || !isNewer(info, VERSION_CODE)) return;
    const run = async () => {
      setReason(null);
      setProgress(0);
      setState('downloading');
      return applyUpdate(info, androidPlatform, setProgress, () => setState('verifying'));
    };
    let r = await run();
    // A download that failed its own checksum is worth one quiet retry before bothering him.
    if (!r.ok && (r.reason === 'checksum' || r.reason === 'size')) r = await run();
    if (r.ok) return setState('installing');
    setReason(r.reason);
    // A refused installer usually means "install unknown apps" is off for Ajaza; send him to the switch.
    setState(r.reason === 'install' ? 'needPermission' : 'error');
  }, [info]);

  const openInstallSettings = useCallback(async () => {
    if (androidPlatform.openInstallSettings) await androidPlatform.openInstallSettings().catch(() => {});
  }, []);

  return { state, info, progress, reason, check, install, openInstallSettings };
}
