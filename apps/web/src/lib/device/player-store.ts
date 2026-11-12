/**
 * Player Local Store: Handles encrypted local storage for device pairing tokens,
 * device ID, and offline grace-period timestamps using WebCrypto AES-GCM.
 */

const DB_NAME = "adscreen_player_db";
const STORE_NAME = "device_vault";
const KEY_NAME = "aes_master_key";

interface StoredDeviceData {
  deviceId: string;
  deviceToken: string;
  deviceName: string;
  orgId: string;
  orgName: string;
  unlockPin?: string;
  lastValidatedAt: number;
}

// Open IndexedDB database
function openDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof window === "undefined" || !window.indexedDB) {
      reject(new Error("IndexedDB unavailable"));
      return;
    }
    const req = window.indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

// Get or create persistent CryptoKey in IndexedDB
async function getCryptoKey(db: IDBDatabase): Promise<CryptoKey> {
  return new Promise(async (resolve, reject) => {
    try {
      const tx = db.transaction(STORE_NAME, "readwrite");
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(KEY_NAME);

      req.onsuccess = async () => {
        if (req.result) {
          try {
            const key = await window.crypto.subtle.importKey(
              "jwk",
              req.result,
              { name: "AES-GCM", length: 256 },
              false,
              ["encrypt", "decrypt"]
            );
            resolve(key);
            return;
          } catch (e) {
            console.warn("Failed to import stored key, generating new:", e);
          }
        }

        // Generate new key
        const newKey = await window.crypto.subtle.generateKey(
          { name: "AES-GCM", length: 256 },
          true,
          ["encrypt", "decrypt"]
        );
        const exported = await window.crypto.subtle.exportKey("jwk", newKey);

        const putTx = db.transaction(STORE_NAME, "readwrite");
        putTx.objectStore(STORE_NAME).put(exported, KEY_NAME);
        putTx.oncomplete = () => resolve(newKey);
        putTx.onerror = () => reject(putTx.error);
      };

      req.onerror = () => reject(req.error);
    } catch (err) {
      reject(err);
    }
  });
}

export async function savePlayerCredentials(data: StoredDeviceData): Promise<void> {
  try {
    const db = await openDB();
    const key = await getCryptoKey(db);

    const iv = window.crypto.getRandomValues(new Uint8Array(12));
    const encoded = new TextEncoder().encode(JSON.stringify(data));

    const ciphertext = await window.crypto.subtle.encrypt(
      { name: "AES-GCM", iv },
      key,
      encoded
    );

    const payload = {
      iv: Array.from(iv),
      data: Array.from(new Uint8Array(ciphertext)),
    };

    const tx = db.transaction(STORE_NAME, "readwrite");
    tx.objectStore(STORE_NAME).put(payload, "credentials_encrypted");
    await new Promise((res, rej) => {
      tx.oncomplete = res;
      tx.onerror = rej;
    });
  } catch (err) {
    console.warn("Falling back to obfuscated sessionStorage/localStorage:", err);
    try {
      localStorage.setItem("adscreen_dev_cred", btoa(JSON.stringify(data)));
    } catch {}
  }
}

export async function loadPlayerCredentials(): Promise<StoredDeviceData | null> {
  try {
    const db = await openDB();
    const key = await getCryptoKey(db);

    const tx = db.transaction(STORE_NAME, "readonly");
    const store = tx.objectStore(STORE_NAME);
    const req = store.get("credentials_encrypted");

    const payload = await new Promise<any>((res, rej) => {
      req.onsuccess = () => res(req.result);
      req.onerror = () => rej(req.error);
    });

    if (!payload || !payload.iv || !payload.data) {
      // Check fallback
      const fallback = localStorage.getItem("adscreen_dev_cred");
      if (fallback) {
        return JSON.parse(atob(fallback));
      }
      return null;
    }

    const iv = new Uint8Array(payload.iv);
    const dataBytes = new Uint8Array(payload.data);

    const decrypted = await window.crypto.subtle.decrypt(
      { name: "AES-GCM", iv },
      key,
      dataBytes
    );

    const decoded = new TextDecoder().decode(decrypted);
    return JSON.parse(decoded) as StoredDeviceData;
  } catch (err) {
    console.warn("Failed to load encrypted credentials:", err);
    try {
      const fallback = localStorage.getItem("adscreen_dev_cred");
      if (fallback) return JSON.parse(atob(fallback));
    } catch {}
    return null;
  }
}

export async function clearPlayerCredentials(): Promise<void> {
  try {
    const db = await openDB();
    const tx = db.transaction(STORE_NAME, "readwrite");
    tx.objectStore(STORE_NAME).delete("credentials_encrypted");
    await new Promise((res, rej) => {
      tx.oncomplete = res;
      tx.onerror = rej;
    });
  } catch {}
  try {
    localStorage.removeItem("adscreen_dev_cred");
  } catch {}
}
