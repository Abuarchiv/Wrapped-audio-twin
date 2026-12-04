// All UI texts, one module per language.
import type { Locale } from '../domain/locales.ts';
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
