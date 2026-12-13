import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { RoleLayout } from "@/components/layout/role-layout";
import { PageBody, PageHeader, Panel } from "@/components/common/page";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import { isDemoMode } from "@/lib/demo-mode";
import { errorMessage } from "@/lib/pedidos";
import { meQueryOptions, requireRole } from "@/lib/queries";

export const Route = createFileRoute("/cuenta")({
  ssr: false,
  beforeLoad: async ({ context }) => {
    const me = await requireRole(context.queryClient, [
      "general",
      "comercial",
      "contable",
      "carnicero",
      "inventario",
    ]);
    return { me };
  },
  head: () => ({ meta: [{ title: "Mi cuenta · Porcicola Ops" }] }),
  component: CuentaPage,
});

function CuentaPage() {
  const { me } = Route.useRouteContext();
  const queryClient = useQueryClient();
  const needsCodigo = me.role === "comercial" || me.role === "carnicero";
  const [nombre, setNombre] = useState(me.fullName ?? "");
  const [codigo, setCodigo] = useState(me.codigoOperario ?? "");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [loading, setLoading] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);

  async function saveProfile(e: React.FormEvent) {
    e.preventDefault();
    setSavingProfile(true);
    try {
      if (isDemoMode()) {
        toast.message("En modo demo el perfil no se guarda en Supabase.");
        return;
      }
      const { error } = await supabase.rpc("actualizar_perfil_operario", {
        p_full_name: nombre,
        p_codigo: codigo,
      });
      if (error) throw error;
      await queryClient.invalidateQueries({ queryKey: ["me"] });
      toast.success("Nombre y código guardados. Aparecerán en los pedidos.");
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setSavingProfile(false);
    }
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (password.length < 4) {
      toast.error("La contraseña debe tener al menos 4 caracteres");
      return;
    }
    if (password !== confirm) {
      toast.error("Las contraseñas no coinciden");
      return;
    }
    setLoading(true);
    try {
      if (isDemoMode()) {
        toast.message("En modo demo no hay contraseña real. Desactiva VITE_DEMO_MODE para Auth.");
        return;
      }
      const { error } = await supabase.auth.updateUser({ password });
      if (error) throw error;
      toast.success("Contraseña actualizada");
      setPassword("");
      setConfirm("");
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }

  return (
    <RoleLayout me={me}>
      <PageHeader title="Mi cuenta" description="Identidad operativa y contraseña." />
      <PageBody className="space-y-4">
        {needsCodigo ? (
          <Panel title="Nombre y código" className="max-w-md">
            <p className="mb-3 text-sm text-muted-foreground">
              Este nombre y código se muestran en cada etapa del pedido para saber quién lo creó o quién lo tomó.
            </p>
            <form onSubmit={saveProfile} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="op-nombre">Nombre</Label>
                <Input id="op-nombre" required value={nombre} onChange={(e) => setNombre(e.target.value)} maxLength={120} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="op-codigo">{me.role === "comercial" ? "Código de comercial" : "Código de despostador"}</Label>
                <Input id="op-codigo" required value={codigo} onChange={(e) => setCodigo(e.target.value)} maxLength={40} placeholder="Ej. C-01" />
              </div>
              <Button type="submit" disabled={savingProfile}>
                {savingProfile ? "Guardando…" : "Guardar identidad"}
              </Button>
            </form>
          </Panel>
        ) : null}
        <Panel title="Cambiar contraseña" className="max-w-md">
          <form onSubmit={onSubmit} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="new-pw">Nueva contraseña</Label>
              <Input
                id="new-pw"
                type="password"
                required
                minLength={4}
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="confirm-pw">Confirmar</Label>
              <Input
                id="confirm-pw"
                type="password"
                required
                minLength={4}
                autoComplete="new-password"
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
              />
            </div>
            <Button type="submit" disabled={loading}>
              {loading ? "Guardando…" : "Guardar contraseña"}
            </Button>
          </form>
        </Panel>
      </PageBody>
    </RoleLayout>
  );
}
