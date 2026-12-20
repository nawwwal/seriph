import type { Firestore } from 'firebase/firestore';
import type { FirebaseStorage } from 'firebase/storage';
import { app } from './app';

let dbPromise: Promise<Firestore> | undefined;
let storagePromise: Promise<FirebaseStorage> | undefined;

async function createDb(): Promise<Firestore> {
  const {
    initializeFirestore,
    persistentLocalCache,
    persistentMultipleTabManager,
    getFirestore,
  } = await import('firebase/firestore');
  if (typeof window === 'undefined') return getFirestore(app);
  try {
    return initializeFirestore(app, {
      localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
    });
  } catch {
    return getFirestore(app);
  }
}

export function getFirestoreDb(): Promise<Firestore> {
  dbPromise ??= createDb();
  return dbPromise;
}

export function getFirebaseStorage(): Promise<FirebaseStorage> {
  storagePromise ??= import('firebase/storage').then(({ getStorage }) => getStorage(app));
  return storagePromise;
}

export { app };
