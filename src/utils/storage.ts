import { RotationState } from '../types/parking';
import { createInitialState } from './rotation';

const STORAGE_KEY = 'giroposti_condominio_state_v1';

export function loadRotationState(): RotationState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return createInitialState();
    const parsed = JSON.parse(raw) as RotationState;
    if (
      !parsed ||
      !parsed.settings ||
      !Array.isArray(parsed.cars) ||
      parsed.cars.length === 0 ||
      !Array.isArray(parsed.history) ||
      parsed.history.length === 0
    ) {
      return createInitialState();
    }
    return parsed;
  } catch {
    return createInitialState();
  }
}

export function saveRotationState(state: RotationState): { ok: boolean; error?: string } {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error
          ? err.message
          : 'Spazio locale esaurito: esporta un archivio CSV per salvare i dati.',
    };
  }
}

export function clearRotationState(): void {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Ignore storage removal errors
  }
}
