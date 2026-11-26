import { useSyncExternalStore } from 'react';
import { getLog, subscribeLog } from '../ai/routingLog';

export const useLog = () => useSyncExternalStore(subscribeLog, getLog);
