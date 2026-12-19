import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Plus, Trash2 } from "lucide-react";
import { SuggestInput, type SuggestItem } from "@/components/common/suggest-input";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { CATALOGO, formatCantidad, formatCOP, type PreferenciaPeso, type Unidad } from "@/lib/pedidos";
import {
  catalogoQueryOptions,
  fetchClientesSugeridos,
  rutasQueryOptions,
  serviciosQueryOptions,
  type CatalogoCorte,
} from "@/lib/queries";
import { listClientesLocal, loadDraft, saveDraft, type ClienteRecurrente } from "@/lib/offline-db";
import { cn } from "@/lib/utils";

export type ClienteForm = {
  cliente_nombre: string;
  cliente_telefono: string;
  cliente_cedula: string;
  cliente_direccion: string;
  cliente_barrio: string;
  cliente_ciudad: string;
  ruta_id: string;
  ruta_nombre: string;
};

export type LineaForm = {
  codigo_plu: string;
  nombre: string;
  cantidad: number;
  unidad: Unidad;
  preparacion: string;
  empaque: string;
  precio_unitario: number;
  precio_carne_kg: number;
  servicio_codigo: string | null;
  servicio_nombre: string | null;
  servicio_precio_kg: number;
};

export type PedidoFormValue = {
  cliente: ClienteForm;
  lineas: LineaForm[];
  notas: string;
  preferencia_peso: PreferenciaPeso | null;
};

export const emptyCliente: ClienteForm = {
  cliente_nombre: "",
  cliente_telefono: "",
  cliente_cedula: "",
  cliente_direccion: "",
  cliente_barrio: "",
  cliente_ciudad: "",
  ruta_id: "",
  ruta_nombre: "",
};

function fallbackCatalog(): CatalogoCorte[] {
  return CATALOGO.map((c) => ({
    codigo_plu: c.codigo_plu,
    nombre: c.nombre,
    unidad: c.unidad,
    precio: c.precio,
    stock: 999,
    reserved: 0,
    disponible: 999,
    updated_at: new Date().toISOString(),
  }));
}

export function lineaFromCatalog(plu: string, catalog: CatalogoCorte[]): LineaForm {
  const item = catalog.find((c) => c.codigo_plu === plu) ?? catalog[0] ?? fallbackCatalog()[0]!;
  return {
    codigo_plu: item.codigo_plu,
    nombre: item.nombre,
    cantidad: 1,
    unidad: item.unidad,
    preparacion: "",
    empaque: "",
    precio_unitario: item.precio,
    precio_carne_kg: item.precio,
    servicio_codigo: null,
    servicio_nombre: null,
    servicio_precio_kg: 0,
  };
}

function precioLinea(carne: number, servicio: number) {
  return Number(carne || 0) + Number(servicio || 0);
}

export function PedidoForm({
  initial,
  submitLabel,
  submitting,
  onSubmit,
  onCancel,
}: {
  initial: PedidoFormValue;
  submitLabel: string;
  submitting?: boolean;
  onSubmit: (v: PedidoFormValue) => void;
  onCancel: () => void;
}) {
  const catalogQ = useQuery(catalogoQueryOptions);
  const srvQ = useQuery(serviciosQueryOptions);
  const rutasQ = useQuery(rutasQueryOptions);
  const catalog = catalogQ.data?.length ? catalogQ.data : fallbackCatalog();
  const servicios = srvQ.data ?? [];
  const rutas = rutasQ.data ?? [];
  const byPlu = useMemo(() => new Map(catalog.map((c) => [c.codigo_plu, c])), [catalog]);
  const defaultPlu = catalog[0]?.codigo_plu ?? "1611";

  const [cliente, setCliente] = useState(initial.cliente);
  const rutaActual = useMemo(() => rutas.find((r) => r.id === cliente.ruta_id) ?? null, [rutas, cliente.ruta_id]);
  const [lineas, setLineas] = useState<LineaForm[]>(
    initial.lineas.length ? initial.lineas : [lineaFromCatalog(defaultPlu, catalog)],
  );
  const [cantidadText, setCantidadText] = useState<Record<number, string>>(() => {
    const init = initial.lineas.length ? initial.lineas : [lineaFromCatalog(defaultPlu, catalog)];
    return Object.fromEntries(init.map((l, i) => [i, l.cantidad > 0 ? String(l.cantidad) : ""]));
  });
  const [notas, setNotas] = useState(initial.notas);
  const [localClientes, setLocalClientes] = useState<ClienteRecurrente[]>([]);
  const [remoteClientes, setRemoteClientes] = useState<SuggestItem[]>([]);
  const draftId = "pedido-form-draft";

  useEffect(() => {
    void listClientesLocal().then(setLocalClientes);
    void loadDraft<PedidoFormValue>(draftId).then((d) => {
      if (!d) return;
      // Solo restaurar si el form estaba vacío (nuevo pedido)
      if (initial.cliente.cliente_nombre.trim()) return;
      setCliente(d.cliente);
      if (d.lineas?.length) {
        setLineas(d.lineas);
        setCantidadText(Object.fromEntries(d.lineas.map((l, i) => [i, l.cantidad > 0 ? String(l.cantidad) : ""])));
      }
      setNotas(d.notas ?? "");
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const t = window.setTimeout(() => {
      void saveDraft(draftId, "pedido_form", {
        cliente,
        lineas,
        notas,
        preferencia_peso: null,
      } satisfies PedidoFormValue);
    }, 400);
    return () => window.clearTimeout(t);
  }, [cliente, lineas, notas]);

  useEffect(() => {
    const q = (cliente.cliente_nombre || cliente.cliente_cedula).trim();
    if (q.length < 1) {
      setRemoteClientes([]);
      return;
    }
    const t = window.setTimeout(() => {
      void fetchClientesSugeridos(q)
        .then((rows) =>
          setRemoteClientes(
            rows.map((r, i) => ({
              id: `r-${i}-${r.cliente_cedula || r.cliente_nombre}`,
              primary: r.cliente_nombre,
              secondary: [r.cliente_cedula, r.cliente_telefono, r.cliente_ciudad].filter(Boolean).join(" · "),
              data: r,
            })),
          ),
        )
        .catch(() => setRemoteClientes([]));
    }, 250);
    return () => window.clearTimeout(t);
  }, [cliente.cliente_nombre, cliente.cliente_cedula]);

  const clienteSuggestItems = useMemo(() => {
    const local: SuggestItem[] = localClientes.map((c) => ({
      id: `l-${c.key}`,
      primary: c.cliente_nombre,
      secondary: [c.cliente_cedula, c.cliente_telefono, c.cliente_ciudad].filter(Boolean).join(" · "),
      data: c,
    }));
    const keys = new Set(local.map((x) => x.primary.toLowerCase() + "|" + (x.secondary ?? "")));
    const merged = [...local];
    for (const r of remoteClientes) {
      const k = r.primary.toLowerCase() + "|" + (r.secondary ?? "");
      if (!keys.has(k)) merged.push(r);
    }
    return merged;
  }, [localClientes, remoteClientes]);

  function applyCliente(data: {
    cliente_nombre?: string | null;
    cliente_telefono?: string | null;
    cliente_cedula?: string | null;
    cliente_direccion?: string | null;
    cliente_barrio?: string | null;
    cliente_ciudad?: string | null;
    ruta_id?: string | null;
    ruta_nombre?: string | null;
  }) {
    setCliente((c) => ({
      ...c,
      cliente_nombre: data.cliente_nombre ?? c.cliente_nombre,
      cliente_telefono: data.cliente_telefono ?? "",
      cliente_cedula: data.cliente_cedula ?? "",
      cliente_direccion: data.cliente_direccion ?? "",
      cliente_barrio: data.cliente_barrio ?? "",
      cliente_ciudad: data.cliente_ciudad ?? c.cliente_ciudad,
      ruta_id: data.ruta_id ?? c.ruta_id,
      ruta_nombre: data.ruta_nombre ?? c.ruta_nombre,
    }));
  }
  const [error, setError] = useState<string | null>(null);

  const total = lineas.reduce((acc, l) => {
    if (l.unidad === "UND") return acc; // cobro según peso real en despostaje
    return acc + Math.round((Number(l.cantidad) || 0) * precioLinea(l.precio_carne_kg, l.servicio_precio_kg));
  }, 0);
  const tieneUnd = lineas.some((l) => l.unidad === "UND");
  const setC = (k: keyof ClienteForm, v: string) => setCliente((c) => ({ ...c, [k]: v }));
  const setL = (i: number, patch: Partial<LineaForm>) => setLineas((ls) => ls.map((l, idx) => (idx === i ? { ...l, ...patch } : l)));

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!cliente.cliente_nombre.trim()) return setError("Escribe el nombre del cliente.");
    if (!cliente.ruta_id) return setError("Elige una ruta.");
    if (!cliente.cliente_ciudad.trim()) return setError("Elige la ciudad de la ruta.");
    if (lineas.length === 0) return setError("Agrega al menos un producto.");
    if (lineas.some((l) => !(Number(l.cantidad) > 0))) return setError("Todas las cantidades deben ser mayores a cero.");
    for (const l of lineas) {
      if (l.unidad === "UND") continue; // disponible de proyección está en kg; und se pesa en despostaje
      const c = byPlu.get(l.codigo_plu);
      if (c && Number(l.cantidad) > c.disponible + 0.0001) {
        return setError(
          `No hay suficiente ${l.nombre}: disponible para vender ${formatCantidad(c.disponible, l.unidad)}, pedido ${formatCantidad(Number(l.cantidad), l.unidad)}.`,
        );
      }
    }
    setError(null);
    const withCatalogPrices = lineas.map((l) => {
      const c = byPlu.get(l.codigo_plu);
      const carne = c?.precio ?? l.precio_carne_kg;
      const srv = l.servicio_codigo
        ? (servicios.find((s) => s.codigo === l.servicio_codigo)?.precio_por_kg ?? l.servicio_precio_kg)
        : 0;
      const srvNombre = l.servicio_codigo
        ? (servicios.find((s) => s.codigo === l.servicio_codigo)?.nombre ?? l.servicio_nombre)
        : null;
      return {
        ...l,
        precio_carne_kg: carne,
        servicio_precio_kg: srv,
        servicio_nombre: srvNombre,
        // Siempre $/kg (también en und): el cobro usa el peso real de despostaje
        precio_unitario: precioLinea(carne, srv),
      };
    });
    const rutaNombre = rutas.find((r) => r.id === cliente.ruta_id)?.nombre ?? cliente.ruta_nombre;
    onSubmit({
      cliente: { ...cliente, ruta_nombre: rutaNombre },
      lineas: withCatalogPrices,
      notas,
      preferencia_peso: null,
    });
  }

  return (
    <form onSubmit={submit} className="space-y-5">
      <fieldset className="grid gap-3 sm:grid-cols-2">
        <legend className="label-caps mb-2">Cliente</legend>
        <div className="sm:col-span-2">
          <Label htmlFor="f-nombre">Nombre *</Label>
          <SuggestInput
            id="f-nombre"
            value={cliente.cliente_nombre}
            maxLength={120}
            placeholder="Empieza a escribir para buscar clientes…"
            items={clienteSuggestItems}
            onChange={(v) => setC("cliente_nombre", v)}
            onPick={(it) => applyCliente((it.data ?? {}) as Parameters<typeof applyCliente>[0])}
          />
        </div>
        <div>
          <Label htmlFor="f-tel">Teléfono</Label>
          <Input id="f-tel" value={cliente.cliente_telefono} onChange={(e) => setC("cliente_telefono", e.target.value)} maxLength={30} />
        </div>
        <div>
          <Label htmlFor="f-ced">Cédula / NIT</Label>
          <SuggestInput
            id="f-ced"
            value={cliente.cliente_cedula}
            maxLength={20}
            placeholder="Buscar por cédula…"
            items={clienteSuggestItems}
            onChange={(v) => setC("cliente_cedula", v)}
            onPick={(it) => applyCliente((it.data ?? {}) as Parameters<typeof applyCliente>[0])}
          />
        </div>
        <div className="sm:col-span-2">
          <Label htmlFor="f-dir">Dirección</Label>
          <Input id="f-dir" value={cliente.cliente_direccion} onChange={(e) => setC("cliente_direccion", e.target.value)} maxLength={200} />
        </div>
        <div>
          <Label htmlFor="f-barrio">Barrio</Label>
          <Input id="f-barrio" value={cliente.cliente_barrio} onChange={(e) => setC("cliente_barrio", e.target.value)} maxLength={80} />
        </div>
        <div>
          <Label>Ruta *</Label>
          <Select
            value={cliente.ruta_id || undefined}
            onValueChange={(id) => {
              const r = rutas.find((x) => x.id === id);
              setCliente((c) => ({
                ...c,
                ruta_id: id,
                ruta_nombre: r?.nombre ?? "",
                cliente_ciudad: r?.ciudades[0] ?? "",
              }));
            }}
          >
            <SelectTrigger aria-label="Ruta">
              <SelectValue placeholder={rutas.length ? "Elegir ruta" : "Crea rutas en Comercial → Rutas"} />
            </SelectTrigger>
            <SelectContent>
              {rutas.map((r) => (
                <SelectItem key={r.id} value={r.id}>
                  {r.nombre}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div>
          <Label>Ciudad *</Label>
          {rutaActual ? (
            <Select value={cliente.cliente_ciudad || undefined} onValueChange={(v) => setC("cliente_ciudad", v)}>
              <SelectTrigger aria-label="Ciudad">
                <SelectValue placeholder="Elegir ciudad" />
              </SelectTrigger>
              <SelectContent>
                {rutaActual.ciudades.map((c) => (
                  <SelectItem key={c} value={c}>
                    {c}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          ) : (
            <Input disabled placeholder="Primero elige una ruta" value="" readOnly />
          )}
        </div>
      </fieldset>

      <fieldset>
        <div className="mb-2 flex items-center justify-between">
          <legend className="label-caps">Productos</legend>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => {
              setLineas((ls) => {
                const next = [...ls, lineaFromCatalog(defaultPlu, catalog)];
                setCantidadText((t) => ({ ...t, [next.length - 1]: "1" }));
                return next;
              });
            }}
          >
            <Plus /> Agregar producto
          </Button>
        </div>
        <p className="mb-2 text-xs text-muted-foreground">
          Precio solo por kg (lo fija el admin). Por unidad (ej. 2 piernas) no hay total anticipado: el cobro sale del peso real en despostaje. Puedes agregar servicio; se cobra por kg pesado.
        </p>
        <div className="space-y-2">
          {lineas.map((l, i) => {
            const stock = byPlu.get(l.codigo_plu);
            const insuficiente =
              l.unidad === "KG" && stock != null && Number(l.cantidad) > stock.disponible + 0.0001;
            const unitPrice = precioLinea(l.precio_carne_kg, l.servicio_precio_kg);
            return (
              <div
                key={i}
                className={cn(
                  "grid grid-cols-2 gap-2 rounded-md border bg-muted/40 p-2.5 sm:grid-cols-12",
                  insuficiente && "border-destructive/50 bg-destructive/5",
                )}
              >
                <div className="col-span-2 sm:col-span-3">
                  <Label className="text-xs">Producto</Label>
                  <Select
                    value={l.codigo_plu}
                    onValueChange={(plu) => {
                      const c = lineaFromCatalog(plu, catalog);
                      setL(i, {
                        codigo_plu: c.codigo_plu,
                        nombre: c.nombre,
                        unidad: c.unidad,
                        precio_carne_kg: c.precio_carne_kg,
                        precio_unitario: precioLinea(c.precio_carne_kg, l.servicio_precio_kg),
                        servicio_codigo: l.servicio_codigo,
                        servicio_nombre: l.servicio_nombre,
                        servicio_precio_kg: l.servicio_precio_kg,
                      });
                      if (c.unidad === "UND") {
                        setCantidadText((t) => ({ ...t, [i]: String(Math.max(1, Math.round(Number(l.cantidad) || 1))) }));
                      }
                    }}
                  >
                    <SelectTrigger aria-label="Producto">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {catalog.map((c) => (
                        <SelectItem key={c.codigo_plu} value={c.codigo_plu}>
                          <span className="font-mono text-xs text-muted-foreground">{c.codigo_plu}</span> {c.nombre}
                          {" · "}
                          <span className="text-xs">disp. {formatCantidad(c.disponible, c.unidad)}</span>
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="sm:col-span-1">
                  <Label className="text-xs">Unidad</Label>
                  <Select
                    value={l.unidad}
                    onValueChange={(u) => {
                      const unidad = u as Unidad;
                      const patch: Partial<LineaForm> = { unidad };
                      // Servicio sigue habilitado en und; el $/kg (carne+srv) se aplica al peso real
                      patch.precio_unitario = precioLinea(l.precio_carne_kg, l.servicio_precio_kg);
                      if (unidad === "UND") {
                        const enteros = Math.max(1, Math.round(Number(l.cantidad) || 1));
                        patch.cantidad = enteros;
                        setCantidadText((t) => ({ ...t, [i]: String(enteros) }));
                      }
                      setL(i, patch);
                    }}
                  >
                    <SelectTrigger aria-label="Unidad">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="KG">kg</SelectItem>
                      <SelectItem value="UND">und</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="sm:col-span-2">
                  <Label className="text-xs">Cantidad ({l.unidad === "KG" ? "kg" : "und"})</Label>
                  <Input
                    type="text"
                    inputMode={l.unidad === "KG" ? "decimal" : "numeric"}
                    value={cantidadText[i] ?? (l.cantidad > 0 ? String(l.cantidad) : "")}
                    onChange={(e) => {
                      let raw = e.target.value.replace(",", ".");
                      if (l.unidad === "UND") {
                        if (raw !== "" && !/^\d*$/.test(raw)) return;
                        if (/^0\d/.test(raw)) raw = String(Number(raw));
                        setCantidadText((t) => ({ ...t, [i]: raw }));
                        if (raw === "") {
                          setL(i, { cantidad: 0 });
                          return;
                        }
                        const n = Number(raw);
                        if (!Number.isNaN(n) && n >= 0) setL(i, { cantidad: n });
                        return;
                      }
                      if (raw !== "" && !/^\d*\.?\d*$/.test(raw)) return;
                      // Evita ceros a la izquierda: 05 → 5; mantiene 0.5
                      if (/^0\d/.test(raw)) raw = String(Number(raw));
                      setCantidadText((t) => ({ ...t, [i]: raw }));
                      if (raw === "" || raw === ".") {
                        setL(i, { cantidad: 0 });
                        return;
                      }
                      const n = Number(raw);
                      if (!Number.isNaN(n) && n >= 0) setL(i, { cantidad: n });
                    }}
                    onBlur={() => {
                      const n = Number(cantidadText[i] ?? l.cantidad);
                      if (l.unidad === "UND") {
                        const enteros = !Number.isNaN(n) && n > 0 ? String(Math.round(n)) : "";
                        setCantidadText((t) => ({ ...t, [i]: enteros }));
                        setL(i, { cantidad: enteros === "" ? 0 : Number(enteros) });
                        return;
                      }
                      const clean = !Number.isNaN(n) && n > 0 ? String(n) : "";
                      setCantidadText((t) => ({ ...t, [i]: clean }));
                      setL(i, { cantidad: clean === "" ? 0 : Number(clean) });
                    }}
                  />
                  {stock && l.unidad === "KG" ? (
                    <p className={cn("mt-0.5 text-[11px]", insuficiente ? "font-medium text-destructive" : "text-muted-foreground")}>
                      Disp. vender: {formatCantidad(stock.disponible, "KG")}
                    </p>
                  ) : l.unidad === "UND" ? (
                    <p className="mt-0.5 text-[11px] text-muted-foreground">Peso y cobro en despostaje</p>
                  ) : null}
                </div>
                <div className="sm:col-span-2">
                  <Label className="text-xs">{l.unidad === "KG" ? "Precio / kg" : "Precio"}</Label>
                  {l.unidad === "UND" ? (
                    <>
                      <Input type="text" readOnly value="Según peso" className="bg-muted" />
                      <p className="mt-0.5 text-[11px] text-muted-foreground">
                        Tarifa {formatCOP(unitPrice)}/kg
                        {l.servicio_codigo
                          ? ` (carne ${formatCOP(l.precio_carne_kg)} + srv ${formatCOP(l.servicio_precio_kg)})`
                          : ""}{" "}
                        · al kg real en despostaje
                      </p>
                    </>
                  ) : (
                    <>
                      <Input type="text" readOnly value={formatCOP(unitPrice)} className="bg-muted" />
                      {l.servicio_codigo ? (
                        <p className="mt-0.5 text-[11px] text-muted-foreground">
                          carne {formatCOP(l.precio_carne_kg)} + srv {formatCOP(l.servicio_precio_kg)}
                        </p>
                      ) : null}
                    </>
                  )}
                </div>
                <div className="sm:col-span-2">
                  <Label className="text-xs">Servicios</Label>
                  <Select
                    value={l.servicio_codigo ?? "none"}
                    onValueChange={(v) => {
                      if (v === "none") {
                        setL(i, {
                          servicio_codigo: null,
                          servicio_nombre: null,
                          servicio_precio_kg: 0,
                          precio_unitario: precioLinea(l.precio_carne_kg, 0),
                        });
                        return;
                      }
                      const s = servicios.find((x) => x.codigo === v);
                      const srv = s?.precio_por_kg ?? 0;
                      setL(i, {
                        servicio_codigo: v,
                        servicio_nombre: s?.nombre ?? null,
                        servicio_precio_kg: srv,
                        precio_unitario: precioLinea(l.precio_carne_kg, srv),
                      });
                    }}
                  >
                    <SelectTrigger aria-label="Servicios">
                      <SelectValue placeholder="Ninguno" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">Ninguno</SelectItem>
                      {servicios.map((s) => (
                        <SelectItem key={s.codigo} value={s.codigo}>
                          {s.nombre} · {formatCOP(s.precio_por_kg)}/kg
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="flex items-end gap-1 sm:col-span-2">
                  <div className="flex-1">
                    <Label className="text-xs">Empaque</Label>
                    <Input value={l.empaque} placeholder="Ej. al vacío" onChange={(e) => setL(i, { empaque: e.target.value })} maxLength={120} />
                  </div>
                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    aria-label={`Quitar ${l.nombre}`}
                    onClick={() => {
                      setLineas((ls) => ls.filter((_, idx) => idx !== i));
                      setCantidadText((t) => {
                        const next: Record<number, string> = {};
                        Object.entries(t).forEach(([k, v]) => {
                          const ki = Number(k);
                          if (ki < i) next[ki] = v;
                          else if (ki > i) next[ki - 1] = v;
                        });
                        return next;
                      });
                    }}
                  >
                    <Trash2 />
                  </Button>
                </div>
              </div>
            );
          })}
        </div>
        <p className="mt-2 text-right text-sm">
          Total estimado: <span className="font-semibold tabular">{formatCOP(total)}</span>
          {tieneUnd ? (
            <span className="mt-0.5 block text-[11px] font-normal text-muted-foreground">
              Sin líneas por unidad (se cobran al pesar en despostaje)
            </span>
          ) : null}
        </p>
      </fieldset>

      <div>
        <Label htmlFor="f-notas">Notas comerciales</Label>
        <Textarea id="f-notas" value={notas} onChange={(e) => setNotas(e.target.value)} maxLength={1000} rows={2} />
      </div>

      {error && <p className="text-sm text-destructive">{error}</p>}
      <div className="flex justify-end gap-2">
        <Button type="button" variant="outline" onClick={onCancel}>
          Cancelar
        </Button>
        <Button type="submit" disabled={submitting}>
          {submitLabel}
        </Button>
      </div>
    </form>
  );
}

export function lineasToPayload(lineas: LineaForm[]) {
  return lineas.map((l) => {
    const srv = Number(l.servicio_precio_kg || 0);
    return {
      codigo_plu: l.codigo_plu,
      nombre: l.nombre,
      cantidad: Number(l.cantidad),
      unidad: l.unidad,
      preparacion: l.preparacion.trim(),
      empaque: l.empaque.trim(),
      precio_unitario: precioLinea(l.precio_carne_kg, srv),
      precio_carne_kg: Number(l.precio_carne_kg),
      servicio_codigo: l.servicio_codigo,
      servicio_nombre: l.servicio_nombre,
      servicio_precio_kg: srv,
    };
  });
}
