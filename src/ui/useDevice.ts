import { useCallback, useEffect, useState } from 'react';
import { checkDevice, prepareDevice, type DeviceInfo } from '../ai/device';
import { friendlyError } from '../ai/errors';

export interface DeviceState {
  info: DeviceInfo | null; progress: number | null; preparing: boolean; error: string | null;
  check: () => Promise<DeviceInfo>;
  /** Must be called from a click handler (no await before it). Resolves true when the model is ready. */
  prepare: () => Promise<boolean>;
}

export function useDevice(aiConfigured: boolean): DeviceState {
  const [info, setInfo] = useState<DeviceInfo | null>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [preparing, setPreparing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const check = useCallback(async () => { const i = await checkDevice(); setInfo(i); return i; }, []);
  useEffect(() => { void check(); }, [check]);

  const prepare = useCallback(async () => {
    if (!aiConfigured) { setError('Firebase keys missing, see SETUP.md'); return false; }
    setPreparing(true); setError(null); setProgress(0);
    try {
      await prepareDevice((f) => setProgress(f));
      setProgress(1);
    } catch (e) {
      setError(friendlyError(e));
    } finally {
      setPreparing(false);
    }
    return (await check()).status === 'ready';
  }, [aiConfigured, check]);

  return { info, progress, preparing, error, check, prepare };
}
