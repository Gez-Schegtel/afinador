// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Ajustes de la app que viajan en el backup (auditoría Q11). Se guardan tal cual están en
 * `localStorage`; cada pantalla ya valida lo que lee, así que un valor dañado vuelve al de fábrica.
 */

/** Claves de ajustes que se llevan de un dispositivo a otro. */
export const PORTABLE_PREFERENCE_KEYS = [
  'afinador_a4_hz',
  'afinador_audio_cues',
  'afinador_chords_dictionary',
  'afinador_chords_identify',
  'afinador_instrument',
  'afinador_intonation_reference',
  'afinador_metronome',
  'afinador_mode',
  'afinador_stability_graph',
  'afinador_target_midi',
  'afinador_tuning_id',
  'endurend_chordpro_prefs',
  'endurend_ear_training',
  'endurend_editor_prefs',
  'endurend_live_scale_colors',
  'endurend_pdf_export',
  'endurend_practice_prefs',
  'endurend_scale_gym',
  'endurend_tabs_instrument_filter',
] as const;

/** Claves que no se copian, y por qué. Una clave nueva tiene que estar en una de las dos listas. */
export const LOCAL_ONLY_KEYS = {
  afinador_chords_identify_hint: 'aviso que ya se cerró en este dispositivo',
  afinador_custom_tunings: 'las afinaciones propias viajan aparte y se suman',
  afinador_manual_mode: 'clave vieja, reemplazada por afinador_mode',
  afinador_recent_tunings: 'lo último usado en este dispositivo',
  endurend_backup_reminder_v1: 'cuándo se hizo el último backup de este dispositivo',
  endurend_key_finder: 'lista de acordes en curso',
  endurend_practice_tracking: 'registrar o no la práctica se decide en cada dispositivo',
  endurend_progression: 'las progresiones guardadas viajan aparte y se suman',
} as const;

export type PortablePreferences = Readonly<Record<string, string>>;

/** Tope por ajuste: el más largo de la app no llega a 1 KB. */
const MAX_VALUE_LENGTH = 20_000;

/** Ajustes guardados en este dispositivo. */
export function readPreferences(storage: Storage = localStorage): PortablePreferences {
  const out: Record<string, string> = {};
  try {
    for (const key of PORTABLE_PREFERENCE_KEYS) {
      const value = storage.getItem(key);
      if (value !== null) out[key] = value;
    }
  } catch {
    // Sin permiso para leer el almacenamiento: el backup sale sin ajustes.
  }
  return out;
}

/** Deja solo ajustes conocidos y con un valor razonable (el archivo puede venir de cualquier lado). */
export function sanitizePreferences(raw: unknown): PortablePreferences {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const source = raw as Record<string, unknown>;
  const out: Record<string, string> = {};
  for (const key of PORTABLE_PREFERENCE_KEYS) {
    const value = Object.hasOwn(source, key) ? source[key] : undefined;
    if (typeof value === 'string' && value.length <= MAX_VALUE_LENGTH) out[key] = value;
  }
  return out;
}

/** Si aplicar esos ajustes cambiaría algo en este dispositivo. */
export function preferencesDiffer(
  preferences: PortablePreferences,
  storage: Storage = localStorage
): boolean {
  const current = readPreferences(storage);
  return Object.entries(preferences).some(([key, value]) => current[key] !== value);
}

/** Reemplaza los ajustes del dispositivo; la app tiene que recargarse para tomarlos. */
export function applyPreferences(
  preferences: PortablePreferences,
  storage: Storage = localStorage
): void {
  for (const [key, value] of Object.entries(sanitizePreferences(preferences))) {
    storage.setItem(key, value);
  }
}
