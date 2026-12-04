// Names for signs and listening times, resolved from the language in hand. Type-only: no dictionary is pulled in.
import { LISTEN_TIMES, SIGNS } from '../domain/types.ts';
import type { ListenTime, Sign } from '../domain/types.ts';
import type { Messages } from './en.ts';

export const signName = (t: Messages, sign: Sign | string): string => t.signs[SIGNS.indexOf(sign as Sign)] ?? sign;
export const listenName = (t: Messages, time: ListenTime | string): string => t.listens[LISTEN_TIMES.indexOf(time as ListenTime)] ?? time;
