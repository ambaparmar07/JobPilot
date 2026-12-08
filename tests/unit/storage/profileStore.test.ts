import { describe, it, expect, beforeEach, vi } from "vitest";
import { ProfileStore, ChromeStorageAdapter } from "../../../src/storage/profileStore";
import { StorageAdapter } from "../../../src/storage/storage";
import { CandidateProfile } from "../../../src/core/types/profile";

class MockMemoryStorageAdapter implements StorageAdapter {
  private store = new Map<string, unknown>();
  public shouldFail = false;

  async get<T>(key: string): Promise<T | null> {
    if (this.shouldFail) {
      throw new Error("Storage operation failed");
    }
    const val = this.store.get(key);
    return val !== undefined ? (val as T) : null;
  }

  async set<T>(key: string, value: T): Promise<void> {
    if (this.shouldFail) {
      throw new Error("Storage operation failed");
    }
    this.store.set(key, value);
  }

  async remove(key: string): Promise<void> {
    if (this.shouldFail) {
      throw new Error("Storage operation failed");
    }
    this.store.delete(key);
  }

  async clear(): Promise<void> {
    if (this.shouldFail) {
      throw new Error("Storage operation failed");
    }
    this.store.clear();
  }
}

describe("ProfileStore", () => {
  let mockAdapter: MockMemoryStorageAdapter;
  let profileStore: ProfileStore;

  const sampleProfile: CandidateProfile = {
    firstName: "Test",
    lastName: "User",
    email: "test@example.com",
    customFields: [{ key: "why leave", value: "Seeking new challenges" }],
  };

  beforeEach(() => {
    mockAdapter = new MockMemoryStorageAdapter();
    profileStore = new ProfileStore(mockAdapter);
  });

  it("1. getProfile() returns null when no profile exists", async () => {
    const profile = await profileStore.getProfile();
    expect(profile).toBeNull();
  });

  it("2. saveProfile() stores the profile and 3. getProfile() retrieves it", async () => {
    await profileStore.saveProfile(sampleProfile);
    const retrieved = await profileStore.getProfile();
    expect(retrieved).toEqual(sampleProfile);
    expect(retrieved?.firstName).toBe("Test");
    expect(retrieved?.email).toBe("test@example.com");
  });

  it("4. clearProfile() removes the stored profile", async () => {
    await profileStore.saveProfile(sampleProfile);
    expect(await profileStore.getProfile()).not.toBeNull();

    await profileStore.clearProfile();
    expect(await profileStore.getProfile()).toBeNull();
  });

  it("5. storage errors are handled/rejected predictably", async () => {
    mockAdapter.shouldFail = true;

    await expect(profileStore.getProfile()).rejects.toThrow("Storage operation failed");
    await expect(profileStore.saveProfile(sampleProfile)).rejects.toThrow(
      "Storage operation failed"
    );
    await expect(profileStore.clearProfile()).rejects.toThrow("Storage operation failed");
  });

  it("6. getProfile() safely returns null for malformed stored data without throwing or overwriting", async () => {
    // Store invalid data (e.g. a string instead of object)
    await mockAdapter.set(ProfileStore.STORAGE_KEY, "corrupted-profile-string");

    const profile = await profileStore.getProfile();
    expect(profile).toBeNull();

    // Verify stored data was not overwritten
    const rawStored = await mockAdapter.get(ProfileStore.STORAGE_KEY);
    expect(rawStored).toBe("corrupted-profile-string");
  });

  it("7. getProfile() safely returns null when stored profile has invalid field types", async () => {
    // Stored object with invalid types
    await mockAdapter.set(ProfileStore.STORAGE_KEY, {
      firstName: 12345, // invalid: must be string
      customFields: "not-an-array", // invalid: must be array
    });

    const profile = await profileStore.getProfile();
    expect(profile).toBeNull();
  });

  it("8. saveProfile() rejects invalid profiles and does not modify storage", async () => {
    const invalidProfile = {
      firstName: 12345, // invalid
    } as unknown as CandidateProfile;

    await expect(profileStore.saveProfile(invalidProfile)).rejects.toThrow(
      "Cannot save invalid profile: CandidateProfile.firstName must be a string if provided"
    );

    // Verify nothing was written to storage
    const stored = await mockAdapter.get(ProfileStore.STORAGE_KEY);
    expect(stored).toBeNull();
  });

  it("9. saveProfile() rejects profiles with invalid customFields", async () => {
    const invalidProfile = {
      customFields: [{ key: "", value: "answer" }],
    } as unknown as CandidateProfile;

    await expect(profileStore.saveProfile(invalidProfile)).rejects.toThrow(
      "Cannot save invalid profile"
    );
  });
});

describe("ChromeStorageAdapter", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("returns null safely when chrome storage API is unavailable in Node", async () => {
    const adapter = new ChromeStorageAdapter();
    const result = await adapter.get("userProfile");
    expect(result).toBeNull();
  });

  it("rejects when chrome storage set is unavailable", async () => {
    const adapter = new ChromeStorageAdapter();
    await expect(adapter.set("userProfile", {})).rejects.toThrow(
      "Chrome storage API is unavailable"
    );
  });

  it("rejects when chrome storage remove is unavailable", async () => {
    const adapter = new ChromeStorageAdapter();
    await expect(adapter.remove("userProfile")).rejects.toThrow(
      "Chrome storage API is unavailable"
    );
  });

  it("rejects when chrome storage clear is unavailable", async () => {
    const adapter = new ChromeStorageAdapter();
    await expect(adapter.clear()).rejects.toThrow("Chrome storage API is unavailable");
  });
});
