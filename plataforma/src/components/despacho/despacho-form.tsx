import { useEffect, useMemo, useState } from "react";
import { SuggestInput, type SuggestItem } from "@/components/common/suggest-input";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  type CumpleTri,
  type DespachoFormato,
  type DespachoRecogida,
  type DespachoSalida,
  type SiNo,
  DESPACHO_FORMATO_LABEL,
} from "@/lib/despacho";
import { listConductoresLocal, type ConductorRecurrente } from "@/lib/offline-db";

function useConductorSuggest() {
  const [rows, setRows] = useState<ConductorRecurrente[]>([]);
  useEffect(() => {
    void listConductoresLocal().then(setRows);
  }, []);
  const items: SuggestItem[] = useMemo(
    () =>
      rows.map((c) => ({
        id: c.key,
        primary: c.nombre || c.placa,
        secondary: [c.placa, c.cedula].filter(Boolean).join(" · "),
        data: c,
      })),
    [rows],
  );
  return { items, refresh: () => void listConductoresLocal().then(setRows) };
}

const VEHICULO_ITEMS: { key: keyof DespachoSalida["vehiculo"]; label: string }[] = [
  { key: "paredes", label: "Paredes" },
  { key: "piso", label: "Piso" },
  { key: "techo", label: "Techo" },
  { key: "cortinas", label: "Cortinas" },
  { key: "estibas", label: "Estibas" },
  { key: "unidad_frigorifica", label: "Unidad frigorífica" },
  { key: "division", label: "División" },
  { key: "dotacion", label: "Dotación" },
  { key: "documentacion", label: "Documentación" },
];

function TriSelect({
  value,
  onChange,
  label,
}: {
  value: CumpleTri;
  onChange: (v: CumpleTri) => void;
  label: string;
}) {
  return (
    <div>
      <Label className="text-xs">{label}</Label>
      <Select value={value} onValueChange={(v) => onChange(v as CumpleTri)}>
        <SelectTrigger className="h-9">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="C">C · Cumple</SelectItem>
          <SelectItem value="NC">N.C · No cumple</SelectItem>
          <SelectItem value="NA">N.A · No aplica</SelectItem>
        </SelectContent>
      </Select>
    </div>
  );
}

function SiNoSelect({ value, onChange, label }: { value: SiNo; onChange: (v: SiNo) => void; label: string }) {
  return (
    <div>
      <Label className="text-xs">{label}</Label>
      <Select value={value} onValueChange={(v) => onChange(v as SiNo)}>
        <SelectTrigger className="h-9">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="SI">Sí</SelectItem>
          <SelectItem value="NO">No</SelectItem>
        </SelectContent>
      </Select>
    </div>
  );
}

export function DespachoFormatoPicker({
  value,
  onChange,
}: {
  value: DespachoFormato;
  onChange: (v: DespachoFormato) => void;
}) {
  return (
    <div>
      <Label>Formato / tipo de salida</Label>
      <Select value={value} onValueChange={(v) => onChange(v as DespachoFormato)}>
        <SelectTrigger className="mt-1">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {(Object.keys(DESPACHO_FORMATO_LABEL) as DespachoFormato[]).map((k) => (
            <SelectItem key={k} value={k}>
              {DESPACHO_FORMATO_LABEL[k]}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}

export function DespachoSalidaForm({
  value,
  onChange,
  showCiudadDestino,
}: {
  value: DespachoSalida;
  onChange: (v: DespachoSalida) => void;
  showCiudadDestino?: boolean;
}) {
  const set = <K extends keyof DespachoSalida>(k: K, v: DespachoSalida[K]) => onChange({ ...value, [k]: v });
  const { items } = useConductorSuggest();
  return (
    <div className="space-y-5">
      <div>
        <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Condiciones del despacho</p>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <div>
            <Label className="text-xs">Fecha de despacho</Label>
            <Input type="date" value={value.fecha_despacho} onChange={(e) => set("fecha_despacho", e.target.value)} />
          </div>
          <div>
            <Label className="text-xs">Hora del cargue</Label>
            <Input type="time" value={value.hora_cargue} onChange={(e) => set("hora_cargue", e.target.value)} />
          </div>
          <div>
            <Label className="text-xs">Placa del vehículo</Label>
            <SuggestInput
              value={value.placa_vehiculo}
              maxLength={10}
              items={items}
              placeholder="Placa…"
              onChange={(v) => set("placa_vehiculo", v.toUpperCase())}
              onPick={(it) => {
                const c = it.data as ConductorRecurrente;
                onChange({
                  ...value,
                  placa_vehiculo: c.placa || value.placa_vehiculo,
                  nombre_conductor: c.nombre || value.nombre_conductor,
                });
              }}
            />
          </div>
          <div>
            <Label className="text-xs">Temp. vehículo (°C)</Label>
            <Input value={value.temp_vehiculo} onChange={(e) => set("temp_vehiculo", e.target.value)} inputMode="decimal" />
          </div>
          <div>
            <Label className="text-xs">Temp. producto refrigerado (°C)</Label>
            <Input
              value={value.temp_producto_refrigerado}
              onChange={(e) => set("temp_producto_refrigerado", e.target.value)}
              inputMode="decimal"
            />
          </div>
          <div>
            <Label className="text-xs">Temp. producto congelado (°C)</Label>
            <Input
              value={value.temp_producto_congelado}
              onChange={(e) => set("temp_producto_congelado", e.target.value)}
              inputMode="decimal"
            />
          </div>
          <div className="sm:col-span-2">
            <Label className="text-xs">Nombre del conductor / responsable</Label>
            <SuggestInput
              value={value.nombre_conductor}
              maxLength={120}
              items={items}
              placeholder="Conductor…"
              onChange={(v) => set("nombre_conductor", v)}
              onPick={(it) => {
                const c = it.data as ConductorRecurrente;
                onChange({
                  ...value,
                  nombre_conductor: c.nombre || value.nombre_conductor,
                  placa_vehiculo: c.placa || value.placa_vehiculo,
                });
              }}
            />
          </div>
          {showCiudadDestino ? (
            <p className="sm:col-span-2 text-xs text-muted-foreground">Ciudad destino sale del pedido / ruta.</p>
          ) : null}
        </div>
      </div>

      <div>
        <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Condiciones del vehículo (C / N.C / N.A)</p>
        <div className="grid gap-2 sm:grid-cols-3">
          {VEHICULO_ITEMS.map((it) => (
            <TriSelect
              key={it.key}
              label={it.label}
              value={value.vehiculo[it.key]}
              onChange={(v) => onChange({ ...value, vehiculo: { ...value.vehiculo, [it.key]: v } })}
            />
          ))}
        </div>
      </div>

      <div>
        <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Documentos entregados</p>
        <div className="grid gap-2 sm:grid-cols-2">
          <SiNoSelect
            label="Facturas"
            value={value.documentos.facturas}
            onChange={(v) => onChange({ ...value, documentos: { ...value.documentos, facturas: v } })}
          />
          <SiNoSelect
            label="Guía de transporte"
            value={value.documentos.guia_transporte}
            onChange={(v) => onChange({ ...value, documentos: { ...value.documentos, guia_transporte: v } })}
          />
          <SiNoSelect
            label="Trazabilidad"
            value={value.documentos.trazabilidad}
            onChange={(v) => onChange({ ...value, documentos: { ...value.documentos, trazabilidad: v } })}
          />
          <SiNoSelect
            label="Otro"
            value={value.documentos.otro}
            onChange={(v) => onChange({ ...value, documentos: { ...value.documentos, otro: v } })}
          />
          {value.documentos.otro === "SI" ? (
            <div className="sm:col-span-2">
              <Label className="text-xs">Detalle otro documento</Label>
              <Input
                value={value.documentos.otro_detalle}
                onChange={(e) => onChange({ ...value, documentos: { ...value.documentos, otro_detalle: e.target.value } })}
              />
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}

export function DespachoRecogidaForm({
  value,
  onChange,
}: {
  value: DespachoRecogida;
  onChange: (v: DespachoRecogida) => void;
}) {
  const set = <K extends keyof DespachoRecogida>(k: K, v: DespachoRecogida[K]) => onChange({ ...value, [k]: v });
  const { items } = useConductorSuggest();
  return (
    <div className="space-y-5">
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <Label className="text-xs">Fecha de despacho</Label>
          <Input type="date" value={value.fecha_despacho} onChange={(e) => set("fecha_despacho", e.target.value)} />
        </div>
        <div>
          <Label className="text-xs">Número de guía</Label>
          <Input value={value.numero_guia} onChange={(e) => set("numero_guia", e.target.value)} />
        </div>
      </div>

      <div>
        <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          Condiciones del vehículo al cargue
        </p>
        <div className="grid gap-2 sm:grid-cols-3">
          {(
            [
              ["plagas", "Presencia de plagas"],
              ["limpieza", "Limpieza interna"],
              ["desinfeccion", "Desinfección"],
              ["documentacion", "Documentación"],
            ] as const
          ).map(([k, label]) => (
            <div key={k}>
              <Label className="text-xs">{label}</Label>
              <Select
                value={value.vehiculo_carga[k]}
                onValueChange={(v) =>
                  onChange({
                    ...value,
                    vehiculo_carga: { ...value.vehiculo_carga, [k]: v as "C" | "NC" },
                  })
                }
              >
                <SelectTrigger className="h-9">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="C">C · Cumple</SelectItem>
                  <SelectItem value="NC">NC · No cumple</SelectItem>
                </SelectContent>
              </Select>
            </div>
          ))}
          <div>
            <Label className="text-xs">Temperatura vehículo (°C)</Label>
            <Input
              value={value.vehiculo_carga.temperatura_c}
              onChange={(e) =>
                onChange({ ...value, vehiculo_carga: { ...value.vehiculo_carga, temperatura_c: e.target.value } })
              }
              inputMode="decimal"
            />
          </div>
        </div>
      </div>

      <div>
        <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Datos del producto</p>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <div>
            <Label className="text-xs">Nº canastillas</Label>
            <Input value={value.num_canastillas} onChange={(e) => set("num_canastillas", e.target.value)} inputMode="numeric" />
          </div>
          <div>
            <Label className="text-xs">Kg despachados</Label>
            <Input value={value.kg_despachados} onChange={(e) => set("kg_despachados", e.target.value)} inputMode="decimal" />
          </div>
          <div>
            <Label className="text-xs">Temp. producto (°C)</Label>
            <Input value={value.temp_producto} onChange={(e) => set("temp_producto", e.target.value)} inputMode="decimal" />
          </div>
          <div className="sm:col-span-2">
            <Label className="text-xs">Ruta destino</Label>
            <Input value={value.ruta_destino} onChange={(e) => set("ruta_destino", e.target.value)} />
          </div>
        </div>
      </div>

      <div>
        <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Vehículo transportador</p>
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <Label className="text-xs">Tipo de vehículo</Label>
            <Select value={value.tipo_vehiculo || undefined} onValueChange={(v) => set("tipo_vehiculo", v as DespachoRecogida["tipo_vehiculo"])}>
              <SelectTrigger>
                <SelectValue placeholder="Elegir" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="isotermo">Isotermo</SelectItem>
                <SelectItem value="frigorifico">Frigorífico</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label className="text-xs">Refrigerante</Label>
            <Input value={value.refrigerante} onChange={(e) => set("refrigerante", e.target.value)} />
          </div>
          <div>
            <Label className="text-xs">Placa</Label>
            <SuggestInput
              value={value.placa}
              maxLength={10}
              items={items}
              placeholder="Placa…"
              onChange={(v) => set("placa", v.toUpperCase())}
              onPick={(it) => {
                const c = it.data as ConductorRecurrente;
                onChange({
                  ...value,
                  placa: c.placa || value.placa,
                  conductor_nombre: c.nombre || value.conductor_nombre,
                  conductor_cedula: c.cedula || value.conductor_cedula,
                });
              }}
            />
          </div>
          <div>
            <Label className="text-xs">Tipo de conservación</Label>
            <Select
              value={value.tipo_conservacion || undefined}
              onValueChange={(v) => set("tipo_conservacion", v as DespachoRecogida["tipo_conservacion"])}
            >
              <SelectTrigger>
                <SelectValue placeholder="Elegir" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="refrigeracion">Refrigeración</SelectItem>
                <SelectItem value="congelacion">Congelación</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label className="text-xs">Conductor · nombre</Label>
            <SuggestInput
              value={value.conductor_nombre}
              items={items}
              placeholder="Conductor…"
              onChange={(v) => set("conductor_nombre", v)}
              onPick={(it) => {
                const c = it.data as ConductorRecurrente;
                onChange({
                  ...value,
                  conductor_nombre: c.nombre || value.conductor_nombre,
                  placa: c.placa || value.placa,
                  conductor_cedula: c.cedula || value.conductor_cedula,
                });
              }}
            />
          </div>
          <div>
            <Label className="text-xs">Conductor · cédula</Label>
            <Input value={value.conductor_cedula} onChange={(e) => set("conductor_cedula", e.target.value)} />
          </div>
        </div>
      </div>

      <div>
        <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Líder de despacho</p>
        <div className="grid gap-3 sm:grid-cols-3">
          <div>
            <Label className="text-xs">Nombre</Label>
            <Input value={value.lider_nombre} onChange={(e) => set("lider_nombre", e.target.value)} />
          </div>
          <div>
            <Label className="text-xs">Cédula</Label>
            <Input value={value.lider_cedula} onChange={(e) => set("lider_cedula", e.target.value)} />
          </div>
          <div>
            <Label className="text-xs">Cargo</Label>
            <Input value={value.lider_cargo} onChange={(e) => set("lider_cargo", e.target.value)} />
          </div>
        </div>
      </div>

      <div>
        <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          Compromiso de temperatura del conductor
        </p>
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <Label className="text-xs">Temp. mínima (°C)</Label>
            <Input value={value.conductor_temp_min} onChange={(e) => set("conductor_temp_min", e.target.value)} inputMode="decimal" />
          </div>
          <div>
            <Label className="text-xs">Temp. máxima (°C)</Label>
            <Input value={value.conductor_temp_max} onChange={(e) => set("conductor_temp_max", e.target.value)} inputMode="decimal" />
          </div>
        </div>
      </div>
    </div>
  );
}
