import { createClient } from "@supabase/supabase-js";

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;

const REMEMBER_SESSION_KEY = "ecole-jennate-remember-session";
const nativeAuthStorage = window.ecoleJennateAuthStorage;

async function getRememberPreference() {
  try {
    const nativeValue = await nativeAuthStorage?.getItem(REMEMBER_SESSION_KEY);
    if (nativeValue !== null && nativeValue !== undefined) {
      return { configured: true, remember: nativeValue === "true" };
    }
  } catch {
    // Use browser storage if the native Windows store is unavailable.
  }

  try {
    const localValue = window.localStorage.getItem(REMEMBER_SESSION_KEY);
    if (localValue !== null) {
      return { configured: true, remember: localValue === "true" };
    }
  } catch {
    // Continue with a temporary session if browser storage is unavailable.
  }

  return { configured: false, remember: false };
}

const authStorage = {
  async getItem(key) {
    const { configured, remember } = await getRememberPreference();

    if (remember && nativeAuthStorage) {
      try {
        const stored = await nativeAuthStorage.getItem(key);
        if (stored !== null && stored !== undefined) return stored;

        // Migrate persistent sessions created by older app versions.
        const legacyValue = window.localStorage.getItem(key);
        if (legacyValue !== null) {
          await nativeAuthStorage.setItem(key, legacyValue);
          window.localStorage.removeItem(key);
          return legacyValue;
        }
        return null;
      } catch {
        return window.localStorage.getItem(key);
      }
    }

    const temporaryValue = window.sessionStorage.getItem(key);
    if (temporaryValue !== null) return temporaryValue;

    // Preserve sessions from versions that did not save this preference.
    return configured ? null : window.localStorage.getItem(key);
  },
  async setItem(key, value) {
    const { remember } = await getRememberPreference();

    if (remember && nativeAuthStorage) {
      try {
        await nativeAuthStorage.setItem(key, value);
        window.localStorage.removeItem(key);
        window.sessionStorage.removeItem(key);
        return;
      } catch {
        // Fall back to localStorage if the native store cannot be written.
      }
    }

    const preferred = remember ? window.localStorage : window.sessionStorage;
    const other = remember ? window.sessionStorage : window.localStorage;
    preferred.setItem(key, value);
    other.removeItem(key);
  },
  async removeItem(key) {
    window.localStorage.removeItem(key);
    window.sessionStorage.removeItem(key);
    try {
      await nativeAuthStorage?.removeItem(key);
    } catch {
      // The browser stores have already been cleared.
    }
  },
};

export async function setAuthSessionPersistence(remember) {
  const value = String(Boolean(remember));
  try {
    window.localStorage.setItem(REMEMBER_SESSION_KEY, value);
  } catch {
    // Native Windows storage may still save the preference.
  }

  try {
    await nativeAuthStorage?.setItem(REMEMBER_SESSION_KEY, value);
  } catch {
    // The browser preference remains available as a fallback.
  }

  try {
    const projectReference = new URL(supabaseUrl).hostname.split(".")[0];
    await nativeAuthStorage?.removeItem(
      `sb-${projectReference}-auth-token`
    );
  } catch {
    // Continue with the browser storage cleanup below.
  }

  // Le formulaire de connexion ne s'affiche que sans session active.
  // Effacer l'ancien jeton permet d'appliquer le choix à la nouvelle session.
  for (const storageName of ["localStorage", "sessionStorage"]) {
    try {
      const storage = window[storageName];
      const authKeys = [];
      for (let index = 0; index < storage.length; index += 1) {
        const key = storage.key(index);
        if (key?.startsWith("sb-") && key.endsWith("-auth-token")) {
          authKeys.push(key);
        }
      }
      authKeys.forEach((key) => {
        storage.removeItem(key);
        nativeAuthStorage?.removeItem(key).catch(() => {});
      });
    } catch {
      // Continue even if a browser storage area is unavailable.
    }
  }
}

if (!supabaseUrl || !supabaseKey) {
  throw new Error("Configuration Supabase manquante.");
}

export const supabase = createClient(supabaseUrl, supabaseKey, {
  auth: {
    storage: authStorage,
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
  },
});
