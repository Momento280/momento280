import { useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { LANGS, setLang, tr, useLang, type Lang } from "@/lib/i18n";
import type { Me } from "@/lib/queries";
import { cn } from "@/lib/utils";

const NAMES: Record<Lang, string> = { es: "Español", en: "English" };

/** ES / EN choice. With `userId` the choice is also saved in that user's profile. */
export function LanguageSwitch({ userId, className }: { userId?: string; className?: string }) {
  const lang = useLang();
  const qc = useQueryClient();

  function choose(next: Lang) {
    if (next === lang) return;
    setLang(next);
    if (!userId) return;
    qc.setQueryData<Me | null>(["me"], (me) => (me ? { ...me, lang: next } : me));
    // The request only goes out once the builder is awaited.
    void supabase
      .from("profiles")
      .update({ lang: next })
      .eq("id", userId)
      .then(({ error }) => {
        if (error) console.error("language preference not saved", error.message);
      });
  }

  return (
    <div
      role="group"
      aria-label={tr("Idioma")}
      className={cn("inline-flex shrink-0 rounded-md border p-0.5 text-xs", className)}
    >
      {LANGS.map((l) => (
        <button
          key={l}
          type="button"
          lang={l}
          title={NAMES[l]}
          aria-label={NAMES[l]}
          aria-pressed={l === lang}
          onClick={() => choose(l)}
          className={cn(
            "rounded-sm px-2 py-1 font-medium uppercase tracking-wider transition-colors",
            l === lang
              ? "bg-primary text-primary-foreground"
              : "text-muted-foreground hover:text-foreground",
          )}
        >
          {l}
        </button>
      ))}
    </div>
  );
}
