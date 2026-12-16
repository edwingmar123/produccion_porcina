import { createFileRoute, redirect } from "@tanstack/react-router";

/** Precios pasó a Admin (/general/precios). Contable ya no edita precios. */
export const Route = createFileRoute("/contable/precios")({
  ssr: false,
  beforeLoad: () => {
    throw redirect({ to: "/contable" });
  },
});
