import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import hero from "@/assets/login-hero.jpg.asset.json";
import { supabase } from "@/integrations/supabase/client";
import { Wordmark } from "@/components/brand";
import { Field } from "@/components/bits";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export const Route = createFileRoute("/auth")({
  head: () => ({
    meta: [
      { title: "Acceder · Momento280" },
      { name: "description", content: "Inicia sesión en tu espacio de Momento280." },
      { property: "og:title", content: "Acceder · Momento280" },
      { property: "og:description", content: "Inicia sesión en tu espacio de Momento280." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: AuthPage,
});

function AuthPage() {
  const navigate = useNavigate();
  const [mode, setMode] = useState<"login" | "forgot">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    if (mode === "login") {
      const { error: err } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
      setBusy(false);
      if (err) {
        setError("Email o contraseña incorrectos.");
        return;
      }
      void navigate({ to: "/inicio" });
    } else {
      const { error: err } = await supabase.auth.resetPasswordForEmail(email.trim(), {
        redirectTo: `${window.location.origin}/reset-password`,
      });
      setBusy(false);
      if (err) {
        setError("No se ha podido enviar el email. Inténtalo de nuevo.");
        return;
      }
      toast.success("Te hemos enviado un email para cambiar la contraseña.");
      setMode("login");
    }
  }

  return (
    <main className="grid min-h-screen lg:grid-cols-2">
      <div className="relative hidden bg-primary lg:block">
        <img src={hero.url} alt="Mesa con velas frente a un castillo al atardecer" fetchPriority="high" className="absolute inset-0 size-full object-cover opacity-70" />
        <div className="absolute inset-0 bg-linear-to-t from-primary/80 to-transparent" />
        <p className="absolute bottom-10 left-10 right-10 font-display text-3xl text-primary-foreground italic">
          Welcome. Seating. Minutas. <span className="text-gold">Nunca dos veces igual.</span>
        </p>
      </div>
      <div className="flex items-center justify-center px-6 py-12">
        <div className="w-full max-w-sm">
          <Link to="/">
            <Wordmark className="text-2xl" />
          </Link>
          <h1 className="mt-8 text-4xl">{mode === "login" ? "Bienvenidos" : "Recuperar contraseña"}</h1>
          <p className="mt-2 text-muted-foreground">
            {mode === "login" ? "Accede con el email y la contraseña que te hemos facilitado." : "Escribe tu email y te enviaremos un enlace."}
          </p>
          <form onSubmit={submit} className="mt-8 grid gap-4">
            <Field label="Email">
              <Input id="email" aria-label="Email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} className="h-11" />
            </Field>
            {mode === "login" && (
              <Field label="Contraseña">
                <Input aria-label="Contraseña" type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} className="h-11" />
              </Field>
            )}
            {error && (
              <p role="alert" className="text-sm text-destructive">
                {error}
              </p>
            )}
            <Button type="submit" size="xl" disabled={busy}>
              {mode === "login" ? "Entrar" : "Enviar enlace"}
            </Button>
          </form>
          <button
            type="button"
            className="mt-4 text-sm text-muted-foreground underline-offset-4 hover:underline"
            onClick={() => {
              setError(null);
              setMode(mode === "login" ? "forgot" : "login");
            }}
          >
            {mode === "login" ? "¿Has olvidado tu contraseña?" : "Volver a iniciar sesión"}
          </button>
        </div>
      </div>
    </main>
  );
}
