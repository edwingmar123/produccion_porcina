import { useEffect, useState } from "react";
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

  const [fullName, setFullName] = useState(me.fullName || "");
  const [codigo, setCodigo] = useState(me.codigoOperario || "");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [loadingProfile, setLoadingProfile] = useState(false);
  const [loadingPw, setLoadingPw] = useState(false);

  useEffect(() => {
    setFullName(me.fullName || "");
    setCodigo(me.codigoOperario || "");
  }, [me.fullName, me.codigoOperario]);

  async function saveProfile(e: React.FormEvent) {
    e.preventDefault();
    setLoadingProfile(true);
    try {
      if (isDemoMode()) {
        toast.message("En modo demo el perfil no se guarda en Auth.");
        return;
      }
      const { error } = await supabase.rpc("actualizar_perfil_operario", {
        p_full_name: fullName.trim(),
        p_codigo: codigo.trim() || (needsCodigo ? "" : "N/A"),
      });
      if (error) throw error;
      toast.success("Perfil actualizado");
      void queryClient.invalidateQueries({ queryKey: meQueryOptions.queryKey });
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setLoadingProfile(false);
    }
  }

  async function onPassword(e: React.FormEvent) {
    e.preventDefault();
    if (password.length < 4) {
      toast.error("La contraseña debe tener al menos 4 caracteres");
      return;
    }
    if (password !== confirm) {
      toast.error("Las contraseñas no coinciden");
      return;
    }
    setLoadingPw(true);
    try {
      if (isDemoMode()) {
        toast.message("En modo demo no hay contraseña real.");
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
      setLoadingPw(false);
    }
  }

  return (
    <RoleLayout me={me}>
      <PageHeader
        title="Mi cuenta"
        description={
          needsCodigo
            ? "Nombre y código aparecen en la trazabilidad de cada pedido que crees o tomes."
            : "Actualiza tu nombre y contraseña."
        }
      />
      <PageBody className="space-y-4">
        <Panel title="Nombre y código" className="max-w-md">
          <form onSubmit={saveProfile} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="full-name">Nombre *</Label>
              <Input
                id="full-name"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                maxLength={120}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="codigo">Código {needsCodigo ? "*" : "(opcional)"}</Label>
              <Input
                id="codigo"
                required={needsCodigo}
                value={codigo}
                onChange={(e) => setCodigo(e.target.value)}
                placeholder={me.role === "comercial" ? "Ej. COM-12" : me.role === "carnicero" ? "Ej. DES-03" : "Opcional"}
                maxLength={40}
              />
              {needsCodigo ? (
                <p className="text-xs text-muted-foreground">
                  Este código viaja con el pedido en todas las etapas.
                </p>
              ) : null}
            </div>
            <Button type="submit" disabled={loadingProfile}>
              {loadingProfile ? "Guardando…" : "Guardar perfil"}
            </Button>
          </form>
        </Panel>

        <Panel title="Cambiar contraseña" className="max-w-md">
          <form onSubmit={onPassword} className="space-y-4">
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
            <Button type="submit" disabled={loadingPw}>
              {loadingPw ? "Guardando…" : "Guardar contraseña"}
            </Button>
          </form>
        </Panel>
      </PageBody>
    </RoleLayout>
  );
}
