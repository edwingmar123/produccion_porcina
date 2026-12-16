import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { RoleLayout } from "@/components/layout/role-layout";
import { PageBody, PageHeader, PageSkeleton, Panel } from "@/components/common/page";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { supabase } from "@/integrations/supabase/client";
import { isDemoMode } from "@/lib/demo-mode";
import { errorMessage } from "@/lib/pedidos";
import { demoDeleteRuta, demoUpsertRuta } from "@/lib/rutas-demo";
import { requireRole, rutasQueryOptions, type RutaRow } from "@/lib/queries";

export const Route = createFileRoute("/comercial/rutas")({
  ssr: false,
  beforeLoad: async ({ context }) => {
    // Hereda rol de /comercial; general también entra por requireRole.
    const me = await requireRole(context.queryClient, ["comercial", "general"]);
    return { me };
  },
  head: () => ({ meta: [{ title: "Rutas · Comercial" }] }),
  component: ComercialRutasPage,
});

function ComercialRutasPage() {
  const { me } = Route.useRouteContext();
  const queryClient = useQueryClient();
  const q = useQuery(rutasQueryOptions);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<RutaRow | null>(null);
  const [nombre, setNombre] = useState("");
  const [ciudadDraft, setCiudadDraft] = useState("");
  const [ciudades, setCiudades] = useState<string[]>([]);

  function openCreate() {
    setEditing(null);
    setNombre("");
    setCiudades([]);
    setCiudadDraft("");
    setOpen(true);
  }

  function openEdit(r: RutaRow) {
    setEditing(r);
    setNombre(r.nombre);
    setCiudades([...r.ciudades]);
    setCiudadDraft("");
    setOpen(true);
  }

  function addCiudad() {
    const c = ciudadDraft.trim();
    if (!c) return;
    if (ciudades.some((x) => x.toLowerCase() === c.toLowerCase())) {
      toast.error("Esa ciudad ya está en la ruta");
      return;
    }
    setCiudades((xs) => [...xs, c]);
    setCiudadDraft("");
  }

  const saveM = useMutation({
    mutationFn: async () => {
      if (isDemoMode()) return demoUpsertRuta(nombre, ciudades, editing?.id);
      const { data, error } = await supabase.rpc("comercial_upsert_ruta", {
        p_nombre: nombre,
        p_ciudades: ciudades,
        p_id: editing?.id,
      });
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      toast.success(editing ? "Ruta actualizada" : "Ruta creada");
      setOpen(false);
      void queryClient.invalidateQueries({ queryKey: ["rutas"] });
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  const delM = useMutation({
    mutationFn: async (id: string) => {
      if (isDemoMode()) {
        demoDeleteRuta(id);
        return;
      }
      const { error } = await supabase.rpc("comercial_delete_ruta", { p_id: id });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Ruta eliminada");
      void queryClient.invalidateQueries({ queryKey: ["rutas"] });
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  return (
    <RoleLayout me={me}>
      <PageHeader
        title="Rutas"
        description="Crea y edita rutas con sus ciudades. Al crear un pedido podrás elegir la ruta en el desplegable."
        actions={
          <Button onClick={openCreate}>
            <Plus /> Nueva ruta
          </Button>
        }
      />
      <PageBody>
        {q.isLoading ? (
          <PageSkeleton />
        ) : (
          <Panel title="Listado">
            {(q.data ?? []).length === 0 ? (
              <p className="text-sm text-muted-foreground">Aún no hay rutas. Crea la primera.</p>
            ) : (
              <div className="space-y-2">
                {(q.data ?? []).map((r) => (
                  <div key={r.id} className="flex flex-wrap items-start justify-between gap-3 border-b py-3 last:border-0">
                    <div className="min-w-0 flex-1">
                      <p className="font-medium">{r.nombre}</p>
                      <p className="mt-0.5 text-sm text-muted-foreground">{r.ciudades.join(" · ")}</p>
                    </div>
                    <div className="flex gap-1">
                      <Button size="sm" variant="outline" onClick={() => openEdit(r)}>
                        <Pencil /> Editar
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        aria-label={`Eliminar ${r.nombre}`}
                        disabled={delM.isPending}
                        onClick={() => {
                          if (confirm(`¿Eliminar la ruta «${r.nombre}»?`)) delM.mutate(r.id);
                        }}
                      >
                        <Trash2 />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Panel>
        )}
      </PageBody>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>{editing ? "Editar ruta" : "Nueva ruta"}</DialogTitle>
            <DialogDescription>Nombre de la ruta y las ciudades que cubre.</DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div>
              <Label htmlFor="ruta-nombre">Nombre</Label>
              <Input
                id="ruta-nombre"
                value={nombre}
                onChange={(e) => setNombre(e.target.value)}
                placeholder="Ej. Valle 1"
                maxLength={80}
              />
            </div>
            <div>
              <Label>Ciudades</Label>
              <div className="mt-1 flex gap-2">
                <Input
                  value={ciudadDraft}
                  onChange={(e) => setCiudadDraft(e.target.value)}
                  placeholder="Ej. Cali"
                  maxLength={80}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      addCiudad();
                    }
                  }}
                />
                <Button type="button" variant="outline" onClick={addCiudad}>
                  Agregar
                </Button>
              </div>
              {ciudades.length > 0 ? (
                <ul className="mt-2 flex flex-wrap gap-1.5">
                  {ciudades.map((c) => (
                    <li key={c} className="flex items-center gap-1 rounded-md border bg-muted/40 px-2 py-1 text-sm">
                      {c}
                      <button
                        type="button"
                        className="text-muted-foreground hover:text-destructive"
                        aria-label={`Quitar ${c}`}
                        onClick={() => setCiudades((xs) => xs.filter((x) => x !== c))}
                      >
                        ×
                      </button>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-1 text-xs text-muted-foreground">Agrega al menos una ciudad.</p>
              )}
            </div>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>
                Cancelar
              </Button>
              <Button
                disabled={saveM.isPending}
                onClick={() => {
                  if (!nombre.trim()) return toast.error("Escribe el nombre de la ruta");
                  if (ciudades.length === 0) return toast.error("Agrega al menos una ciudad");
                  saveM.mutate();
                }}
              >
                Guardar
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </RoleLayout>
  );
}
