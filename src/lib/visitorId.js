// One random id per browser, kept in localStorage.
//
// This used to be a FingerprintJS hash, but the open-source build gives the same
// id to devices with identical hardware/software (e.g. two iPhones of the same
// model and iOS version), so different people were merged into one row and new
// visitors appeared not to register. Existing stored ids are kept as they are.
const KEY = "visitor_id";

const randomId = () =>
  globalThis.crypto?.randomUUID?.() ??
  "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    return (c === "x" ? r : (r & 0x3) | 0x8).toString(16);
  });

let memoryId = null; // fallback when storage is blocked (some private modes)

export const getVisitorId = () => {
  try {
    let id = localStorage.getItem(KEY);
    if (!id) {
      id = randomId();
      localStorage.setItem(KEY, id);
    }
    return id;
  } catch {
    memoryId ??= randomId();
    return memoryId;
  }
};
