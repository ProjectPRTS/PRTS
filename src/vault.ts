import type { Config, Entry, Profile } from "./model";
const enc = new TextEncoder(),
  dec = new TextDecoder();
const random = (n: number) => crypto.getRandomValues(new Uint8Array(n));
async function keyFor(password: string, salt: Uint8Array<ArrayBuffer>) {
  const base = await crypto.subtle.importKey(
    "raw",
    enc.encode(password),
    "PBKDF2",
    false,
    ["deriveKey"],
  );
  return crypto.subtle.deriveKey(
    { name: "PBKDF2", salt, iterations: 600000, hash: "SHA-256" },
    base,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
}
async function seal(key: CryptoKey, data: Uint8Array<ArrayBuffer>) {
  const iv = random(12);
  const bytes = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, data);
  return { iv, bytes };
}
type Box = Awaited<ReturnType<typeof seal>>;
async function read(key: CryptoKey, b: Box) {
  try {
    return new Uint8Array(
      await crypto.subtle.decrypt(
        { name: "AES-GCM", iv: new Uint8Array(b.iv) },
        key,
        new Uint8Array(b.bytes),
      ),
    );
  } catch {
    throw Error("Неверный пароль или повреждённые данные");
  }
}
export async function protect(data: Uint8Array, password: string) {
  const salt = random(16),
    box = await seal(await keyFor(password, salt), new Uint8Array(data));
  const out = new Uint8Array(28 + box.bytes.byteLength);
  out.set(salt);
  out.set(box.iv, 16);
  out.set(new Uint8Array(box.bytes), 28);
  return out;
}
export async function unlock(data: Uint8Array<ArrayBuffer>, password: string) {
  return read(await keyFor(password, data.slice(0, 16)), {
    iv: data.slice(16, 28),
    bytes: data.slice(28).buffer,
  });
}
let db: Promise<IDBDatabase> | undefined;
export function initVault() {
  return (db ??= new Promise<IDBDatabase>((resolve, reject) => {
    const r = indexedDB.open("prts-vault", 1);
    r.onupgradeneeded = () => r.result.createObjectStore("profiles");
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  }));
}
type RecordData = {
  salt: Uint8Array<ArrayBuffer>;
  memory: Box;
  inference: Box;
  token: string;
};
async function storage(
  id: string,
  change?: { value?: RecordData; expected?: string },
) {
  const database = await initVault();
  return new Promise<RecordData | undefined>((resolve, reject) => {
    const tx = database.transaction(
        "profiles",
        change ? "readwrite" : "readonly",
      ),
      store = tx.objectStore("profiles"),
      get = store.get(id);
    get.onsuccess = () => {
      if (!change) return;
      if (get.result?.token !== change.expected) {
        tx.abort();
        return;
      }
      if (change.value) store.put(change.value, id);
      else store.delete(id);
    };
    tx.oncomplete = () => resolve(get.result);
    tx.onabort = () =>
      reject(tx.error || Error("Профиль изменён. Войдите заново."));
  });
}
let session:
  | {
      key: CryptoKey;
      profile: Profile;
      salt: Uint8Array<ArrayBuffer>;
      token?: string;
    }
  | undefined;
let pending = Promise.resolve(),
  epoch = 0;
type Input = {
  name?: string;
  password?: string;
  owner?: string;
  items?: Entry[];
  config?: Config;
};
export function api(op: string, data: Input = {}): Promise<Profile> {
  if (op === "logout") {
    epoch++;
    session = undefined;
    return Promise.resolve({ name: "", items: [] });
  }
  const generation = epoch;
  const task = pending.then(async () => {
    const check = () => {
      if (generation !== epoch) throw Error("Сеанс завершён");
    };
    check();
    const name = (data.name ?? data.owner ?? "").trim(),
      id = "prts.profile." + name;
    let active = session;
    if (op === "register" || op === "login") {
      if (!name || !data.password || data.password.length < 6)
        throw Error("Введите имя и пароль от 6 символов");
      const saved = await storage(id),
        legacy = JSON.parse(localStorage.getItem(id) || "null");
      if (op === "register" && (saved || legacy)) throw Error("Имя уже занято");
      if (op === "login" && !saved && !legacy)
        throw Error("Неверное имя или пароль");
      const salt =
          saved?.salt ?? (legacy ? new Uint8Array(legacy.salt) : random(16)),
        key = await keyFor(data.password, salt);
      let profile: Profile = { name, items: [] };
      if (saved) {
        profile = JSON.parse(dec.decode(await read(key, saved.memory)));
        const derived: [number, Entry][] = JSON.parse(
          dec.decode(await read(key, saved.inference)),
        );
        for (const [i, item] of derived) profile.items.splice(i, 0, item);
      } else if (legacy)
        profile = JSON.parse(dec.decode(await read(key, legacy)));
      active = { profile, salt, key, token: saved?.token };
    }
    check();
    if (!active || active.profile.name !== name)
      throw Error("Войдите в профиль заново");
    if (op === "delete") {
      await storage(id, { expected: active.token });
      localStorage.removeItem(id);
      session = undefined;
      epoch++;
      return { name: "", items: [] };
    }
    const profile = { ...active.profile };
    if (op === "append") profile.items = profile.items.concat(data.items ?? []);
    if (op === "settings") profile.settings = data.config;
    if (op !== "login" || !active.token) {
      const derived: [number, Entry][] = [];
      const items = profile.items.filter((e, i) => {
        if (["principle", "audit", "review", "test"].includes(e.type)) {
          derived.push([i, e]);
          return false;
        }
        return true;
      });
      const memory = await seal(
          active.key,
          enc.encode(JSON.stringify({ ...profile, items })),
        ),
        inference = await seal(active.key, enc.encode(JSON.stringify(derived))),
        token = crypto.randomUUID();
      check();
      await storage(id, {
        expected: active.token,
        value: { memory, inference, salt: active.salt, token },
      });
      localStorage.removeItem(id);
      active.token = token;
    }
    check();
    session = { ...active, profile };
    return profile;
  });
  pending = task.then(
    () => {},
    () => {},
  );
  return task;
}
