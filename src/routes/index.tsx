import { createFileRoute, Link } from "@tanstack/react-router";
import hero from "@/assets/login-hero.jpg.asset.json";
import { Wordmark } from "@/components/brand";
import { Button } from "@/components/ui/button";
import { tr } from "@/lib/i18n";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: tr("Momento280 · Espacio de bodas") },
      {
        name: "description",
        content: tr(
          "Accede a tu espacio de Momento280: diseños, seating y fechas de tu boda en un solo lugar.",
        ),
      },
      { property: "og:title", content: tr("Momento280 · Espacio de bodas") },
      {
        property: "og:description",
        content: tr("Diseños, seating y fechas de tu boda en un solo lugar."),
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
});

function Index() {
  return (
    <main className="relative flex min-h-screen items-end overflow-hidden bg-primary text-primary-foreground sm:items-center">
      <img
        src={hero.url}
        alt={tr("Mesa redonda con velas y mantel marfil frente a un castillo al atardecer")}
        fetchPriority="high"
        className="absolute inset-0 size-full object-cover opacity-55"
      />
      <div className="absolute inset-0 bg-linear-to-t from-primary via-primary/40 to-transparent" />
      <div className="relative mx-auto w-full max-w-3xl px-6 py-16 text-center">
        <Wordmark className="text-2xl sm:text-3xl" />
        <h1 className="mt-6 text-5xl leading-tight sm:text-7xl">
          {tr("El lenguaje visual")} <em className="text-gold">{tr("de vuestra boda")}</em>
        </h1>
        <p className="mx-auto mt-5 max-w-xl text-base font-light text-primary-foreground/80 sm:text-lg">
          {tr(
            "Diseños, seating plan y fechas clave en un solo lugar, para novios, wedding planners y nuestro estudio.",
          )}
        </p>
        <Button asChild variant="gold" size="xl" className="mt-8">
          <Link to="/auth">{tr("Acceder a mi espacio")}</Link>
        </Button>
      </div>
    </main>
  );
}
