import type { Locale } from "../config";
import { en } from "./en";
import { es, type Dictionary } from "./es";

export type { Dictionary };

/** Los dos diccionarios son chicos: van juntos también al cliente. */
export const dictionaries: Record<Locale, Dictionary> = { en, es };
