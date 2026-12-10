const DB_NAME = 'acadpath-prospectus';
const STORE_NAME = 'documents';
const FILE_KEY = 'confirmed-prospectus';

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);

    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(STORE_NAME)) {
        request.result.createObjectStore(STORE_NAME);
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function transaction<T>(
  mode: IDBTransactionMode,
  action: (store: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  const db = await openDatabase();

  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, mode);
      const request = action(tx.objectStore(STORE_NAME));

      tx.oncomplete = () => resolve(request.result);
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}

export async function storeProspectus(file: File): Promise<void> {
  await transaction('readwrite', (store) =>
    store.put(file, FILE_KEY),
  );
}

export async function readProspectus(): Promise<File | null> {
  const file = await transaction('readonly', (store) =>
    store.get(FILE_KEY),
  );
  return file instanceof File ? file : null;
}

export async function deleteProspectus(): Promise<void> {
  await transaction('readwrite', (store) =>
    store.delete(FILE_KEY),
  );
}
