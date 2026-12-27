// Passes one screenshot from the home page to the review page, inside this browser. It is removed as soon as it is read.
const run = (mode, work) => new Promise((done, fail) => {
  const opening = indexedDB.open('designflow-handoff', 1);
  opening.onupgradeneeded = () => opening.result.createObjectStore('file');
  opening.onerror = () => fail(opening.error);
  opening.onsuccess = () => {
    const db = opening.result, change = db.transaction('file', mode), request = work(change.objectStore('file'));
    change.oncomplete = () => { db.close(); done(request.result); };
    change.onerror = change.onabort = () => { db.close(); fail(change.error); };
  };
});

export const leave = file => run('readwrite', store => store.put(file, 'next'));

/** The waiting screenshot, or nothing. Never throws: without storage the visitor simply chooses the file again. */
export async function collect() {
  try {
    const file = await run('readonly', store => store.get('next'));
    if (file) await run('readwrite', store => store.delete('next'));
    return file;
  } catch { return undefined; }
}
