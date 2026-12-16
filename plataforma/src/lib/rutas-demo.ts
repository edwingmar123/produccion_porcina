export type Ruta = {
  id: string;
  nombre: string;
  ciudades: string[];
  created_at: string;
  updated_at: string;
};

const KEY = "porcicola-demo-rutas-v1";

function nowIso() {
  return new Date().toISOString();
}

function seed(): Ruta[] {
  const t = nowIso();
  return [
    { id: "ruta-valle-1", nombre: "Valle 1", ciudades: ["Cali", "Yumbo", "Jamundí", "Palmira"], created_at: t, updated_at: t },
    { id: "ruta-valle-2", nombre: "Valle 2", ciudades: ["Buenaventura", "Buga", "Tuluá", "Cartago"], created_at: t, updated_at: t },
    { id: "ruta-risaralda", nombre: "Risaralda", ciudades: ["Pereira", "Dosquebradas", "Santa Rosa de Cabal"], created_at: t, updated_at: t },
  ];
}

function read(): Ruta[] {
  if (typeof window === "undefined") return seed();
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) {
      const s = seed();
      localStorage.setItem(KEY, JSON.stringify(s));
      return s;
    }
    return JSON.parse(raw) as Ruta[];
  } catch {
    const s = seed();
    localStorage.setItem(KEY, JSON.stringify(s));
    return s;
  }
}

function write(rutas: Ruta[]) {
  if (typeof window === "undefined") return;
  localStorage.setItem(KEY, JSON.stringify(rutas));
}

export function demoListRutas(): Ruta[] {
  return [...read()].sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));
}

export function demoUpsertRuta(nombre: string, ciudades: string[], id?: string | null): Ruta {
  const cleanNombre = nombre.trim();
  const cleanCiudades = [...new Set(ciudades.map((c) => c.trim()).filter(Boolean))];
  if (!cleanNombre) throw new Error("El nombre de la ruta es obligatorio");
  if (cleanCiudades.length === 0) throw new Error("Agrega al menos una ciudad a la ruta");
  const list = read();
  const dup = list.find((r) => r.nombre.toLowerCase() === cleanNombre.toLowerCase() && r.id !== id);
  if (dup) throw new Error("Ya existe una ruta con ese nombre");
  const t = nowIso();
  if (!id) {
    const row: Ruta = { id: crypto.randomUUID(), nombre: cleanNombre, ciudades: cleanCiudades, created_at: t, updated_at: t };
    list.push(row);
    write(list);
    return row;
  }
  const idx = list.findIndex((r) => r.id === id);
  if (idx < 0) throw new Error("Ruta no encontrada");
  const row = { ...list[idx]!, nombre: cleanNombre, ciudades: cleanCiudades, updated_at: t };
  list[idx] = row;
  write(list);
  return row;
}

export function demoDeleteRuta(id: string) {
  write(read().filter((r) => r.id !== id));
}
