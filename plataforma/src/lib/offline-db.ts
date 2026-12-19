/** IndexedDB local: borradores y operaciones pendientes de sync. */

const DB_NAME = "porcicola-offline-v1";
const DB_VERSION = 1;

export type OfflineDraft = {
  id: string;
  kind: "pedido_form" | "despacho_form";
  payload: unknown;
  updatedAt: string;
};

export type OfflinePendingOp = {
  id: string;
  kind: string;
  payload: unknown;
  createdAt: string;
  lastError?: string | null;
};

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(new Error("IndexedDB no disponible"));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains("drafts")) {
        db.createObjectStore("drafts", { keyPath: "id" });
      }
      if (!db.objectStoreNames.contains("pending")) {
        db.createObjectStore("pending", { keyPath: "id" });
      }
      if (!db.objectStoreNames.contains("clientes")) {
        db.createObjectStore("clientes", { keyPath: "key" });
      }
      if (!db.objectStoreNames.contains("conductores")) {
        db.createObjectStore("conductores", { keyPath: "key" });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error("No se pudo abrir IndexedDB"));
  });
}

function txDone(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error("Error IndexedDB"));
    tx.onabort = () => reject(tx.error ?? new Error("Transacción abortada"));
  });
}

async function put(store: string, value: unknown) {
  const db = await openDb();
  const tx = db.transaction(store, "readwrite");
  tx.objectStore(store).put(value);
  await txDone(tx);
  db.close();
}

async function get<T>(store: string, key: string): Promise<T | null> {
  const db = await openDb();
  const tx = db.transaction(store, "readonly");
  const req = tx.objectStore(store).get(key);
  const result = await new Promise<T | undefined>((resolve, reject) => {
    req.onsuccess = () => resolve(req.result as T | undefined);
    req.onerror = () => reject(req.error);
  });
  await txDone(tx);
  db.close();
  return result ?? null;
}

async function getAll<T>(store: string): Promise<T[]> {
  const db = await openDb();
  const tx = db.transaction(store, "readonly");
  const req = tx.objectStore(store).getAll();
  const result = await new Promise<T[]>((resolve, reject) => {
    req.onsuccess = () => resolve((req.result as T[]) ?? []);
    req.onerror = () => reject(req.error);
  });
  await txDone(tx);
  db.close();
  return result;
}

async function del(store: string, key: string) {
  const db = await openDb();
  const tx = db.transaction(store, "readwrite");
  tx.objectStore(store).delete(key);
  await txDone(tx);
  db.close();
}

export async function saveDraft(id: string, kind: OfflineDraft["kind"], payload: unknown) {
  const row: OfflineDraft = { id, kind, payload, updatedAt: new Date().toISOString() };
  await put("drafts", row);
}

export async function loadDraft<T>(id: string): Promise<T | null> {
  const row = await get<OfflineDraft>("drafts", id);
  return (row?.payload as T) ?? null;
}

export async function clearDraft(id: string) {
  await del("drafts", id);
}

export async function enqueuePending(kind: string, payload: unknown) {
  const row: OfflinePendingOp = {
    id: crypto.randomUUID(),
    kind,
    payload,
    createdAt: new Date().toISOString(),
    lastError: null,
  };
  await put("pending", row);
  return row.id;
}

export async function listPending(): Promise<OfflinePendingOp[]> {
  return getAll<OfflinePendingOp>("pending");
}

export async function removePending(id: string) {
  await del("pending", id);
}

export type ClienteRecurrente = {
  key: string;
  cliente_nombre: string;
  cliente_telefono: string;
  cliente_cedula: string;
  cliente_direccion: string;
  cliente_barrio: string;
  cliente_ciudad: string;
  ruta_id: string;
  ruta_nombre: string;
  updatedAt: string;
};

export async function upsertClienteLocal(c: Omit<ClienteRecurrente, "key" | "updatedAt">) {
  const key = (c.cliente_cedula || c.cliente_nombre).trim().toLowerCase();
  if (!key) return;
  const row: ClienteRecurrente = { ...c, key, updatedAt: new Date().toISOString() };
  await put("clientes", row);
}

export async function listClientesLocal(): Promise<ClienteRecurrente[]> {
  return getAll<ClienteRecurrente>("clientes");
}

export type ConductorRecurrente = {
  key: string;
  nombre: string;
  cedula: string;
  placa: string;
  updatedAt: string;
};

export async function upsertConductorLocal(c: { nombre: string; cedula?: string; placa: string }) {
  const nombre = c.nombre.trim();
  const placa = c.placa.trim().toUpperCase();
  if (!nombre && !placa) return;
  const key = `${placa || "sin-placa"}|${nombre.toLowerCase()}`;
  const row: ConductorRecurrente = {
    key,
    nombre,
    cedula: (c.cedula ?? "").trim(),
    placa,
    updatedAt: new Date().toISOString(),
  };
  await put("conductores", row);
}

export async function listConductoresLocal(): Promise<ConductorRecurrente[]> {
  return getAll<ConductorRecurrente>("conductores");
}

export function isOnline() {
  return typeof navigator === "undefined" ? true : navigator.onLine;
}
