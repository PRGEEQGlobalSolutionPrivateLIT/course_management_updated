import type { TextEditorValue } from '../../content-management/text-editor/TextEditor';
import type { Draft } from './content';

export type SavedDocument = TextEditorValue & {
  pdfKey?: string;
  pdfName?: string;
};

const cache = new Map<string, SavedDocument>();

function uniqueId(): string {
  if (
    typeof globalThis.crypto !== 'undefined' &&
    typeof globalThis.crypto.randomUUID === 'function'
  ) {
    return globalThis.crypto.randomUUID();
  }

  return `${Date.now()}-${Math.random()
    .toString(36)
    .slice(2)}`;
}

export function readDocument(
  raw?: string
): SavedDocument | undefined {
  try {
    const v = JSON.parse(raw || 'null');

    return v?.documentKey
      ? cache.get(v.documentKey)
      : v || undefined;
  } catch {
    return undefined;
  }
}

async function database(): Promise<IDBDatabase> {
  if (typeof indexedDB === 'undefined') {
    throw new Error(
      'Learning document storage is available only in the browser.'
    );
  }

  return new Promise((resolve, reject) => {
    const r = indexedDB.open(
      'neurolxp-learning-documents',
      1
    );

    r.onupgradeneeded = () => {
      if (!r.result.objectStoreNames.contains('pdf')) {
        r.result.createObjectStore('pdf');
      }
    };

    r.onsuccess = () => {
      const db = r.result;

      db.onversionchange = () => db.close();

      resolve(db);
    };

    r.onerror = () =>
      reject(
        r.error ||
          new Error('Unable to open learning document storage.')
      );

    r.onblocked = () =>
      reject(
        new Error(
          'Learning document storage is blocked by another browser tab.'
        )
      );
  });
}

export async function storePdf(
  key: string,
  blob: Blob
): Promise<void> {
  if (!key?.trim()) {
    throw new Error('Document storage key is required.');
  }

  const db = await database();

  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction('pdf', 'readwrite');

      tx.objectStore('pdf').put(blob, key);

      tx.oncomplete = () => resolve();

      tx.onabort = tx.onerror = () =>
        reject(
          tx.error ||
            new Error('Unable to save learning document.')
        );
    });
  } finally {
    db.close();
  }
}

export async function readPdf(
  key: string
): Promise<Blob> {
  if (!key?.trim()) {
    throw new Error('Document storage key is required.');
  }

  const db = await database();

  try {
    return await new Promise<Blob>((resolve, reject) => {
      const tx = db.transaction('pdf', 'readonly');

      const r = tx.objectStore('pdf').get(key);

      r.onsuccess = () =>
        r.result instanceof Blob
          ? resolve(r.result)
          : reject(new Error('Document unavailable'));

      r.onerror = () =>
        reject(
          r.error ||
            new Error('Unable to read learning document.')
        );

      tx.onabort = () =>
        reject(
          tx.error ||
            new Error('Document retrieval was interrupted.')
        );
    });
  } finally {
    db.close();
  }
}

export async function storeLearningDocument(
  key: string,
  value: SavedDocument
): Promise<string> {
  if (!key?.trim()) {
    throw new Error('Learning document key is required.');
  }

  // Each saved document receives an independent reference.
  // Updating a revised course must not overwrite the document
  // referenced by an existing published course version.
  const documentKey = `document:${key}:${uniqueId()}`;

  const serialized = JSON.stringify(value);

  await storePdf(
    documentKey,
    new Blob([serialized], {
      type: 'application/json'
    })
  );

  cache.set(
    documentKey,
    JSON.parse(serialized) as SavedDocument
  );

  return JSON.stringify({
    documentKey,
    pdfKey: value.pdfKey,
    pdfName: value.pdfName,
    title: value.title
  });
}

export async function hydrateLearningDocuments(
  raws: (string | undefined)[]
): Promise<void> {
  const keys = new Set<string>();

  for (const raw of raws) {
    if (!raw) continue;

    const value = JSON.parse(raw);

    if (
      typeof value?.documentKey === 'string' &&
      !cache.has(value.documentKey)
    ) {
      keys.add(value.documentKey);
    }
  }

  await Promise.all(
    Array.from(keys).map(async documentKey => {
      const blob = await readPdf(documentKey);

      const saved = JSON.parse(
        await blob.text()
      ) as SavedDocument;

      if (
        !saved?.document ||
        typeof saved.html !== 'string'
      ) {
        throw new Error('Invalid saved document');
      }

      cache.set(documentKey, saved);
    })
  );
}

export async function storeEditorRecovery(
  key: string,
  value: TextEditorValue
): Promise<void> {
  await storePdf(
    'recovery:' + key,
    new Blob([JSON.stringify(value)], {
      type: 'application/json'
    })
  );
}

export async function readEditorRecovery(
  key: string
): Promise<TextEditorValue | undefined> {
  try {
    return JSON.parse(
      await (
        await readPdf('recovery:' + key)
      ).text()
    );
  } catch {
    return undefined;
  }
}

export async function removeEditorRecovery(
  key: string
): Promise<void> {
  const db = await database();

  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction('pdf', 'readwrite');

      tx.objectStore('pdf').delete('recovery:' + key);

      tx.oncomplete = () => resolve();

      tx.onabort = tx.onerror = () =>
        reject(
          tx.error ||
            new Error('Unable to remove editor recovery.')
        );
    });
  } finally {
    db.close();
  }
}

// -----------------------------------------------------
// Course draft storage
// Existing IndexedDB schema and legacy draft compatibility
// -----------------------------------------------------

export async function storeCourseDraft(
  tenant: string,
  draft: Draft
): Promise<string> {
  if (!tenant?.trim()) {
    throw new Error('Institution ID is required.');
  }

  if (
    !draft?.id ||
    !draft.fields ||
    !Array.isArray(draft.chapters)
  ) {
    throw new Error('Invalid course draft');
  }

  // Every save has an independent storage reference.
  // Older published versions retain their original payload.
  const draftKey =
    'course-draft:' +
    tenant +
    ':' +
    draft.id +
    ':' +
    uniqueId();

  await storePdf(
    draftKey,
    new Blob([JSON.stringify(draft)], {
      type: 'application/json'
    })
  );

  return JSON.stringify({ draftKey });
}

export async function readCourseDraft(
  raw: string | null | undefined,
  expectedTenant?: string,
  expectedCourseId?: string
): Promise<Draft | null> {
  if (!raw) return null;

  const parsed = JSON.parse(raw);

  if (parsed?.draftKey !== undefined) {
    if (
      typeof parsed.draftKey !== 'string' ||
      !parsed.draftKey.startsWith('course-draft:')
    ) {
      throw new Error('Invalid course draft reference.');
    }

    if (
      expectedTenant &&
      !parsed.draftKey.startsWith(
        'course-draft:' + expectedTenant + ':'
      )
    ) {
      throw new Error(
        'Course draft belongs to another institution.'
      );
    }

    if (
      expectedTenant &&
      expectedCourseId &&
      !parsed.draftKey.startsWith(
        'course-draft:' +
          expectedTenant +
          ':' +
          expectedCourseId +
          ':'
      )
    ) {
      throw new Error(
        'Course draft reference does not match the selected course.'
      );
    }
  }

  const value = parsed?.draftKey
    ? JSON.parse(
        await (
          await readPdf(parsed.draftKey)
        ).text()
      )
    : parsed;

  if (
    !value ||
    typeof value.id !== 'string' ||
    !value.id ||
    !value.fields ||
    typeof value.fields !== 'object' ||
    Array.isArray(value.fields) ||
    !Array.isArray(value.chapters)
  ) {
    throw new Error('Invalid course draft');
  }

  if (
    expectedCourseId &&
    value.id !== expectedCourseId
  ) {
    throw new Error(
      'Saved draft does not match the selected course.'
    );
  }

  // Legacy inline drafts remain supported.
  return value as Draft;
}

// -----------------------------------------------------
// Course learning document compaction
// -----------------------------------------------------

export async function compactCourseDocuments(
  tenant: string,
  draft: Draft
): Promise<Draft> {
  if (!tenant?.trim() || !draft?.id) {
    throw new Error(
      'Institution and course draft IDs are required.'
    );
  }

  return {
    ...draft,

    chapters: await Promise.all(
      draft.chapters.map(async c => ({
        ...c,

        lessons: await Promise.all(
          c.lessons.map(async l => ({
            ...l,

            topics: await Promise.all(
              l.topics.map(async t => {
                if (!t.document) {
                  return t;
                }

                const raw = JSON.parse(t.document);

                // Existing immutable document references
                // are retained when duplicating or revising
                // a course.
                if (raw?.documentKey) {
                  return t;
                }

                if (
                  !raw ||
                  typeof raw !== 'object' ||
                  Array.isArray(raw)
                ) {
                  throw new Error(
                    'Invalid learning document in topic: ' +
                      t.id
                  );
                }

                return {
                  ...t,

                  document: await storeLearningDocument(
                    tenant +
                      ':' +
                      draft.id +
                      ':' +
                      t.id +
                      ':' +
                      uniqueId(),

                    raw as SavedDocument
                  )
                };
              })
            )
          }))
        )
      }))
    )
  };
}