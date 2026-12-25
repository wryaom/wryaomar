import { ErpState } from '../types/erp';
import { EMPTY_ERP_STATE } from '../data/seedData';
import { normalizeErpState } from './analytics';

const STORAGE_KEY = 'just_erp_state_v2';
const THEME_KEY = 'just_erp_theme_v1';
const AUTO_BACKUP_KEY = 'just_erp_auto_backup_v1';

export function loadErpState(): ErpState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return EMPTY_ERP_STATE;
    const parsed = JSON.parse(raw) as Partial<ErpState>;
    if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.invoices) || !Array.isArray(parsed.customers)) {
      return EMPTY_ERP_STATE;
    }
    return normalizeErpState(parsed, EMPTY_ERP_STATE);
  } catch {
    return EMPTY_ERP_STATE;
  }
}

export function saveErpState(state: ErpState): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function resetErpState(): ErpState {
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // ignore
  }
  return EMPTY_ERP_STATE;
}

export function loadTheme(): 'light' | 'dark' {
  try {
    const raw = window.localStorage.getItem(THEME_KEY);
    return raw === 'dark' ? 'dark' : 'light';
  } catch {
    return 'light';
  }
}

export function saveTheme(theme: 'light' | 'dark'): void {
  try {
    window.localStorage.setItem(THEME_KEY, theme);
  } catch {
    // ignore
  }
}

export function loadAutoBackupEnabled(): boolean {
  try {
    const raw = window.localStorage.getItem(AUTO_BACKUP_KEY);
    return raw !== 'false';
  } catch {
    return true;
  }
}

export function saveAutoBackupEnabled(enabled: boolean): void {
  try {
    window.localStorage.setItem(AUTO_BACKUP_KEY, enabled ? 'true' : 'false');
  } catch {
    // ignore
  }
}
