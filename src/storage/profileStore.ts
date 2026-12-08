import { CandidateProfile } from "../core/types/profile";
import { StorageAdapter } from "./storage";
import { validateCandidateProfile, migrateProfile } from "../core/validation/profile";

export class ChromeStorageAdapter implements StorageAdapter {
  async get<T>(key: string): Promise<T | null> {
    return new Promise((resolve, reject) => {
      if (typeof chrome === "undefined" || !chrome.storage || !chrome.storage.local) {
        resolve(null);
        return;
      }
      chrome.storage.local.get([key], (result) => {
        if (chrome.runtime && chrome.runtime.lastError) {
          reject(new Error(chrome.runtime.lastError.message));
        } else if (result && result[key] !== undefined) {
          resolve(result[key] as T);
        } else {
          resolve(null);
        }
      });
    });
  }

  async set<T>(key: string, value: T): Promise<void> {
    return new Promise((resolve, reject) => {
      if (typeof chrome === "undefined" || !chrome.storage || !chrome.storage.local) {
        reject(new Error("Chrome storage API is unavailable"));
        return;
      }
      chrome.storage.local.set({ [key]: value }, () => {
        if (chrome.runtime && chrome.runtime.lastError) {
          reject(new Error(chrome.runtime.lastError.message));
        } else {
          resolve();
        }
      });
    });
  }

  async remove(key: string): Promise<void> {
    return new Promise((resolve, reject) => {
      if (typeof chrome === "undefined" || !chrome.storage || !chrome.storage.local) {
        reject(new Error("Chrome storage API is unavailable"));
        return;
      }
      chrome.storage.local.remove([key], () => {
        if (chrome.runtime && chrome.runtime.lastError) {
          reject(new Error(chrome.runtime.lastError.message));
        } else {
          resolve();
        }
      });
    });
  }

  async clear(): Promise<void> {
    return new Promise((resolve, reject) => {
      if (typeof chrome === "undefined" || !chrome.storage || !chrome.storage.local) {
        reject(new Error("Chrome storage API is unavailable"));
        return;
      }
      chrome.storage.local.clear(() => {
        if (chrome.runtime && chrome.runtime.lastError) {
          reject(new Error(chrome.runtime.lastError.message));
        } else {
          resolve();
        }
      });
    });
  }
}

export class ProfileStore {
  public static readonly STORAGE_KEY = "userProfile";
  private readonly storage: StorageAdapter;

  constructor(storageAdapter: StorageAdapter = new ChromeStorageAdapter()) {
    this.storage = storageAdapter;
  }

  /**
   * Retrieves and validates the stored candidate profile.
   * If stored data is missing or malformed, returns null safely without throwing
   * or modifying storage.
   */
  async getProfile(): Promise<CandidateProfile | null> {
    const raw = await this.storage.get<unknown>(ProfileStore.STORAGE_KEY);
    if (raw === null || raw === undefined) {
      return null;
    }

    const validation = validateCandidateProfile(raw);
    if (!validation.success) {
      // Malformed stored data: do not throw, do not overwrite, return null safely
      return null;
    }

    return migrateProfile(validation.data);
  }

  /**
   * Validates and saves a candidate profile to storage.
   * Throws a descriptive error if the profile fails validation.
   */
  async saveProfile(profile: CandidateProfile): Promise<void> {
    const validation = validateCandidateProfile(profile);
    if (!validation.success) {
      throw new Error(`Cannot save invalid profile: ${validation.errors.join("; ")}`);
    }

    return this.storage.set<CandidateProfile>(ProfileStore.STORAGE_KEY, validation.data);
  }

  /**
   * Removes the candidate profile from storage.
   */
  async clearProfile(): Promise<void> {
    return this.storage.remove(ProfileStore.STORAGE_KEY);
  }
}
