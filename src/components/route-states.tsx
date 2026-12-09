import { Link, useRouter, type ErrorComponentProps } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";

export function RouteError({ error, reset }: ErrorComponentProps) {
  const router = useRouter();
  console.error(error);
  return (
    <div className="mx-auto max-w-md py-24 text-center">
      <h1 className="text-3xl">No se ha podido cargar</h1>
      <p className="mt-2 text-muted-foreground">Ha habido un problema al cargar esta página.</p>
      <Button
        className="mt-6"
        onClick={() => {
          void router.invalidate();
          reset();
        }}
      >
        Reintentar
      </Button>
    </div>
  );
}

export function RouteNotFound() {
  return (
    <div className="mx-auto max-w-md py-24 text-center">
      <h1 className="text-3xl">No encontrado</h1>
      <p className="mt-2 text-muted-foreground">No existe o no tienes acceso.</p>
      <Button asChild className="mt-6">
        <Link to="/inicio">Volver al inicio</Link>
      </Button>
    </div>
  );
}
