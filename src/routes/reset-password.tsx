import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Wordmark } from "@/components/brand";
import { Field } from "@/components/bits";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export const Route = createFileRoute("/reset-password")({
  head: () => ({
    meta: [
      { title: "Nueva contraseña · Momento280" },
      { name: "description", content: "Elige una nueva contraseña para tu espacio de Momento280." },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: ResetPage,
});

function ResetPage() {
  const navigate = useNavigate();
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const { error: err } = await supabase.auth.updateUser({ password });
    setBusy(false);
    if (err) {
      setError(
        /weak|easy to guess/i.test(err.message)
          ? "Esa contraseña es demasiado fácil de adivinar. Elige otra."
          : "No se ha podido cambiar. Abre de nuevo el enlace del email.",
      );
      return;
    }
    toast.success("Contraseña actualizada.");
    void navigate({ to: "/inicio" });
  }

  return (
    <main className="flex min-h-screen items-center justify-center px-6">
      <form onSubmit={submit} className="grid w-full max-w-sm gap-4">
        <Wordmark className="text-2xl" />
        <h1 className="mt-4 text-4xl">Nueva contraseña</h1>
        <Field label="Contraseña nueva">
          <Input aria-label="Contraseña nueva" type="password" autoComplete="new-password" minLength={8} required value={password} onChange={(e) => setPassword(e.target.value)} className="h-11" />
        </Field>
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
        <Button type="submit" size="xl" disabled={busy}>
          Guardar
        </Button>
      </form>
    </main>
  );
}
