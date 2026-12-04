// All UI texts, one module per language. Signs and listening times are lists in the order of SIGNS and LISTEN_TIMES.
import type { Locale } from '../domain/locales.ts';
import { LISTEN_TIMES, SIGNS } from '../domain/types.ts';
import type { ListenTime, Sign } from '../domain/types.ts';
import { de } from './de.ts';
import { en } from './en.ts';
import type { Messages } from './en.ts';
import { es } from './es.ts';
import { fr } from './fr.ts';
import { it } from './it.ts';
import { nl } from './nl.ts';
import { pl } from './pl.ts';
import { pt } from './pt.ts';
import { tr } from './tr.ts';

export type { Messages };
export const MESSAGES: Record<Locale, Messages> = { en, de, es, pt, fr, it, nl, pl, tr };

export const signName = (t: Messages, sign: Sign): string => t.signs[SIGNS.indexOf(sign)] ?? sign;
export const listenName = (t: Messages, time: ListenTime): string => t.listens[LISTEN_TIMES.indexOf(time)] ?? time;
