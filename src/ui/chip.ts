import type { LogEntry } from '../ai/routingLog';

/** True once any cloud request actually left the browser in this session (bytes were sent). */
export const sharedWithCloud = (log: LogEntry[]) => log.some((e) => e.ranOn === 'in_cloud' && e.bytesOut > 0);

/** Header chip text: honest before and after the first savings-plan or question request. */
export const privacyChipLabel = (log: LogEntry[]) => (sharedWithCloud(log) ? 'Private · only totals shared' : 'Private · nothing uploaded');
