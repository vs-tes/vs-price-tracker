/**
 * Local price checks (IndexedDB).
 * Photos and prices stay on this device. Records use UUIDs and updatedAt
 * so a later sync layer can wrap these functions without changing screens.
 */

const DB_NAME = "vs-price-tracker";
const DB_VERSION = 2;

export const CURRENCIES = ["JPY", "PHP", "USD"];
export const DEFAULT_CATEGORIES = ["Groceries", "Hardware", "Household"];

export const DEFAULT_COL_WIDTHS = {
  item: 34,
  price: 14,
  store: 16,
  checkedAt: 16,
  unitPrice: 20,
};

export const DEFAULT_SETTINGS = {
  theme: "light",
  currency: "JPY",
  weightBasis: "100g",
  volumeBasis: "100ml",
  lengthBasis: "1m",
  freezeItemColumn: true,
  colWidths: { ...DEFAULT_COL_WIDTHS },
  stores: [],
  categories: DEFAULT_CATEGORIES,
};

function openDb() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains("checks")) {
        db.createObjectStore("checks", { keyPath: "id" });
      }
      if (!db.objectStoreNames.contains("photos")) {
        db.createObjectStore("photos", { keyPath: "id" });
      }
      if (!db.objectStoreNames.contains("settings")) {
        db.createObjectStore("settings", { keyPath: "id" });
      }
      if (!db.objectStoreNames.contains("sales")) {
        db.createObjectStore("sales", { keyPath: "id" });
      }
      if (!db.objectStoreNames.contains("wishlist")) {
        db.createObjectStore("wishlist", { keyPath: "id" });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function txDone(tx) {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error || new Error("Database transaction aborted"));
  });
}

function requestToPromise(request) {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export async function listChecks() {
  const db = await openDb();
  const tx = db.transaction("checks", "readonly");
  const rows = (await requestToPromise(tx.objectStore("checks").getAll())) || [];
  await txDone(tx);
  return rows;
}

export async function getCheck(id) {
  const db = await openDb();
  const tx = db.transaction("checks", "readonly");
  const row = (await requestToPromise(tx.objectStore("checks").get(id))) || null;
  await txDone(tx);
  return row;
}

export async function saveCheck(check) {
  const row = { ...check, updatedAt: new Date().toISOString() };
  const db = await openDb();
  const tx = db.transaction("checks", "readwrite");
  tx.objectStore("checks").put(row);
  await txDone(tx);
  return row;
}

export async function deleteCheck(id) {
  const db = await openDb();
  const tx = db.transaction(["checks", "photos"], "readwrite");
  tx.objectStore("checks").delete(id);
  tx.objectStore("photos").delete(id);
  await txDone(tx);
}

async function listStore(name) {
  const db = await openDb();
  const tx = db.transaction(name, "readonly");
  const rows = (await requestToPromise(tx.objectStore(name).getAll())) || [];
  await txDone(tx);
  return rows;
}

async function getStoreRow(name, id) {
  const db = await openDb();
  const tx = db.transaction(name, "readonly");
  const row = (await requestToPromise(tx.objectStore(name).get(id))) || null;
  await txDone(tx);
  return row;
}

async function saveStoreRow(name, record) {
  const row = { ...record, updatedAt: new Date().toISOString() };
  const db = await openDb();
  const tx = db.transaction(name, "readwrite");
  tx.objectStore(name).put(row);
  await txDone(tx);
  return row;
}

async function deleteStoreRow(name, id) {
  const db = await openDb();
  const tx = db.transaction([name, "photos"], "readwrite");
  tx.objectStore(name).delete(id);
  tx.objectStore("photos").delete(id);
  await txDone(tx);
}

export async function listSales() {
  return listStore("sales");
}

export async function getSale(id) {
  return getStoreRow("sales", id);
}

export async function saveSale(sale) {
  return saveStoreRow("sales", sale);
}

export async function deleteSale(id) {
  return deleteStoreRow("sales", id);
}

export async function listWishlist() {
  return listStore("wishlist");
}

export async function getWishlistItem(id) {
  return getStoreRow("wishlist", id);
}

export async function saveWishlistItem(item) {
  return saveStoreRow("wishlist", item);
}

export async function deleteWishlistItem(id) {
  return deleteStoreRow("wishlist", id);
}

export async function savePhoto(id, blob) {
  const db = await openDb();
  const tx = db.transaction("photos", "readwrite");
  tx.objectStore("photos").put({ id, blob });
  await txDone(tx);
}

export async function getPhoto(id) {
  const db = await openDb();
  const tx = db.transaction("photos", "readonly");
  const row = await requestToPromise(tx.objectStore("photos").get(id));
  await txDone(tx);
  return row?.blob || null;
}

export async function deletePhoto(id) {
  const db = await openDb();
  const tx = db.transaction("photos", "readwrite");
  tx.objectStore("photos").delete(id);
  await txDone(tx);
}

export async function copyPhoto(fromId, toId) {
  if (!fromId || !toId || fromId === toId) return;
  const db = await openDb();
  const tx = db.transaction("photos", "readwrite");
  const store = tx.objectStore("photos");
  const row = await requestToPromise(store.get(fromId));
  if (row?.blob) store.put({ id: toId, blob: row.blob });
  await txDone(tx);
}

export async function renameItem(fromName, toName) {
  const from = String(fromName || "").trim();
  const to = String(toName || "").trim();
  if (!from || !to) return 0;
  const checks = await listChecks();
  const fromKey = from.toLowerCase().replace(/\s+/g, " ");
  let count = 0;
  for (const row of checks) {
    const current = String(row.item || "")
      .trim()
      .toLowerCase()
      .replace(/\s+/g, " ");
    if (current !== fromKey) continue;
    await saveCheck({ ...row, item: to });
    count += 1;
  }
  return count;
}

function uniqueNames(values) {
  const seen = new Set();
  const names = [];
  for (const value of values || []) {
    const trimmed = String(value || "").trim();
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    names.push(trimmed);
  }
  return names;
}

function cleanColWidths(raw) {
  const keys = Object.keys(DEFAULT_COL_WIDTHS);
  const next = {};
  let sum = 0;
  for (const key of keys) {
    const value = Number(raw?.[key]);
    next[key] = Number.isFinite(value) && value > 0 ? value : DEFAULT_COL_WIDTHS[key];
    sum += next[key];
  }
  if (!(sum > 0)) return { ...DEFAULT_COL_WIDTHS };
  for (const key of keys) next[key] = Math.round((next[key] / sum) * 1000) / 10;
  return next;
}

function cleanSettings(next) {
  const currency = CURRENCIES.includes(next?.currency) ? next.currency : DEFAULT_SETTINGS.currency;
  const stores = uniqueNames(next?.stores);
  const categories = Array.isArray(next?.categories) ? uniqueNames(next.categories) : [...DEFAULT_CATEGORIES];
  return {
    id: "app",
    theme: next?.theme === "dark" ? "dark" : "light",
    currency,
    weightBasis: next?.weightBasis || DEFAULT_SETTINGS.weightBasis,
    volumeBasis: next?.volumeBasis || DEFAULT_SETTINGS.volumeBasis,
    lengthBasis: next?.lengthBasis || DEFAULT_SETTINGS.lengthBasis,
    freezeItemColumn: next?.freezeItemColumn !== false,
    colWidths: cleanColWidths(next?.colWidths),
    stores,
    categories,
    updatedAt: next?.updatedAt || new Date().toISOString(),
  };
}

export async function getSettings() {
  const db = await openDb();
  const tx = db.transaction("settings", "readonly");
  const row = (await requestToPromise(tx.objectStore("settings").get("app"))) || null;
  await txDone(tx);
  return cleanSettings({
    ...DEFAULT_SETTINGS,
    ...(row || {}),
    stores: row?.stores || [],
    categories: Array.isArray(row?.categories) ? row.categories : DEFAULT_CATEGORIES,
    updatedAt: row?.updatedAt,
  });
}

export async function saveSettings(next) {
  const row = cleanSettings({ ...next, updatedAt: new Date().toISOString() });
  const db = await openDb();
  const tx = db.transaction("settings", "readwrite");
  tx.objectStore("settings").put(row);
  await txDone(tx);
  return row;
}

async function listPhotosEncoded() {
  const db = await openDb();
  const tx = db.transaction("photos", "readonly");
  const photos = (await requestToPromise(tx.objectStore("photos").getAll())) || [];
  await txDone(tx);
  return Promise.all(
    photos.map(
      (row) =>
        new Promise((resolve) => {
          if (!row?.blob) {
            resolve(null);
            return;
          }
          const reader = new FileReader();
          reader.onload = () => resolve({ id: row.id, dataUrl: reader.result });
          reader.onerror = () => resolve(null);
          reader.readAsDataURL(row.blob);
        })
    )
  ).then((rows) => rows.filter(Boolean));
}

export async function exportData() {
  const checks = await listChecks();
  const sales = await listSales();
  const wishlist = await listWishlist();
  const settings = await getSettings();
  const photos = await listPhotosEncoded();
  return {
    app: "vs-price-tracker",
    version: 3,
    exportedAt: new Date().toISOString(),
    checks,
    sales,
    wishlist,
    photos,
    settings: {
      theme: settings.theme,
      currency: settings.currency,
      weightBasis: settings.weightBasis,
      volumeBasis: settings.volumeBasis,
      lengthBasis: settings.lengthBasis,
      freezeItemColumn: settings.freezeItemColumn !== false,
      colWidths: settings.colWidths,
      stores: settings.stores || [],
      categories: settings.categories || [],
    },
  };
}

export async function importData(payload) {
  if (payload?.app !== "vs-price-tracker" || !Array.isArray(payload.checks)) {
    throw new Error("Invalid backup file");
  }
  const keepSales = !Array.isArray(payload.sales);
  const keepWishlist = !Array.isArray(payload.wishlist);
  const keptPhotos = [];
  if (keepSales || keepWishlist) {
    const ids = [];
    if (keepSales) ids.push(...(await listSales()).map((row) => row.id));
    if (keepWishlist) ids.push(...(await listWishlist()).map((row) => row.id));
    for (const id of ids) {
      const blob = await getPhoto(id);
      if (blob) keptPhotos.push({ id, blob });
    }
  }
  const db = await openDb();
  const stores = ["checks", "photos"];
  if (!keepSales) stores.push("sales");
  if (!keepWishlist) stores.push("wishlist");
  const tx = db.transaction(stores, "readwrite");
  tx.objectStore("checks").clear();
  tx.objectStore("photos").clear();
  for (const row of payload.checks) {
    if (row?.id) tx.objectStore("checks").put(row);
  }
  if (!keepSales) {
    tx.objectStore("sales").clear();
    for (const row of payload.sales) {
      if (row?.id) tx.objectStore("sales").put(row);
    }
  }
  if (!keepWishlist) {
    tx.objectStore("wishlist").clear();
    for (const row of payload.wishlist) {
      if (row?.id) tx.objectStore("wishlist").put(row);
    }
  }
  await txDone(tx);
  for (const photo of payload.photos || []) {
    if (!photo?.id || !photo?.dataUrl) continue;
    const blob = await (await fetch(photo.dataUrl)).blob();
    await savePhoto(photo.id, blob);
  }
  for (const photo of keptPhotos) {
    await savePhoto(photo.id, photo.blob);
  }
  if (payload.settings) return saveSettings(payload.settings);
  return getSettings();
}
