import { useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { Plus } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { usersQuery, type AppUser } from "@/lib/queries";
import { roleLabel } from "@/lib/labels";
import { createUser, updateUser } from "@/lib/users.functions";
import { isDemo } from "@/lib/demo/mode";
import { demoSaveUser } from "@/lib/demo/client";
import { Field, PageHeader, Pill, SimpleSelect } from "@/components/bits";
import { RouteError, RouteNotFound } from "@/components/route-states";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { tr } from "@/lib/i18n";

export const Route = createFileRoute("/_authenticated/_admin/usuarios")({
  loader: ({ context }) => context.queryClient.ensureQueryData(usersQuery),
  head: () => ({
    meta: [
      { title: "Usuarios · Momento280" },
      { name: "description", content: tr("Planners y novios con acceso a Momento280.") },
    ],
  }),
  component: UsersPage,
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
});

type Draft = {
  id: string | null;
  full_name: string;
  email: string;
  phone: string;
  role: "planner" | "cliente";
  password: string;
};
const roleOptions = () => [
  { value: "planner", label: tr("Wedding planner") },
  { value: "cliente", label: tr("Novios") },
];

function UsersPage() {
  const { data: users } = useSuspenseQuery(usersQuery);
  const qc = useQueryClient();
  const create = useServerFn(createUser);
  const update = useServerFn(updateUser);
  const [draft, setDraft] = useState<Draft | null>(null);

  const save = useMutation({
    mutationFn: async (d: Draft): Promise<{ ok: true } | { ok: false; error: string }> => {
      if (isDemo()) {
        // Example users only: no real account is created or changed.
        demoSaveUser(d);
        return { ok: true };
      }
      return d.id
        ? update({
            data: {
              id: d.id,
              full_name: d.full_name,
              phone: d.phone,
              role: d.role,
              password: d.password || null,
            },
          })
        : create({
            data: {
              full_name: d.full_name,
              email: d.email,
              phone: d.phone,
              role: d.role,
              password: d.password,
            },
          });
    },
    onSuccess: (res) => {
      if (!res.ok) {
        toast.error(tr(res.error));
        return;
      }
      toast.success(tr("Usuario guardado."));
      setDraft(null);
      void qc.invalidateQueries({ queryKey: ["users"] });
    },
    onError: () => toast.error(tr("No se ha podido guardar el usuario.")),
  });

  const groups: { role: AppUser["role"]; title: string }[] = [
    { role: "admin", title: tr("Equipo Momento280") },
    { role: "planner", title: tr("Wedding planners") },
    { role: "cliente", title: tr("Novios") },
  ];
  const valid =
    draft &&
    draft.full_name.trim() &&
    (draft.id
      ? !draft.password || draft.password.length >= 8
      : draft.email.trim() && draft.password.length >= 8);

  return (
    <div>
      <PageHeader eyebrow={tr("Accesos")} title={tr("Usuarios")}>
        <Button
          variant="gold"
          onClick={() =>
            setDraft({
              id: null,
              full_name: "",
              email: "",
              phone: "",
              role: "planner",
              password: "",
            })
          }
        >
          <Plus /> {tr("Nuevo usuario")}
        </Button>
      </PageHeader>
      <div className="grid gap-8">
        {groups.map((g) => {
          const list = users.filter((u) => u.role === g.role);
          return (
            <section key={g.title}>
              <h2 className="mb-3 text-2xl">{g.title}</h2>
              {list.length === 0 ? (
                <p className="text-sm text-muted-foreground">{tr("Nadie todavía.")}</p>
              ) : (
                <ul className="grid gap-2">
                  {list.map((u) => (
                    <li
                      key={u.id}
                      className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 rounded-xl border bg-card p-4"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-medium">{u.full_name || u.email}</p>
                        <p className="truncate text-sm text-muted-foreground">
                          {u.email}
                          {u.phone ? ` · ${u.phone}` : ""}
                        </p>
                      </div>
                      {u.role === "admin" ? (
                        <Pill tone="dark">{roleLabel("admin")}</Pill>
                      ) : (
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() =>
                            setDraft({
                              id: u.id,
                              full_name: u.full_name,
                              email: u.email,
                              phone: u.phone ?? "",
                              role: u.role === "cliente" ? "cliente" : "planner",
                              password: "",
                            })
                          }
                        >
                          {tr("Editar")}
                        </Button>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </section>
          );
        })}
      </div>

      <Dialog open={draft !== null} onOpenChange={(o) => !o && setDraft(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="font-display text-2xl">
              {draft?.id ? tr("Editar usuario") : tr("Nuevo usuario")}
            </DialogTitle>
            <DialogDescription>
              {draft?.id
                ? tr("Deja la contraseña vacía para no cambiarla.")
                : tr("Comparte el email y la contraseña con la persona para que pueda entrar.")}
            </DialogDescription>
          </DialogHeader>
          {draft && (
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label={tr("Nombre")}>
                <Input
                  aria-label={tr("Nombre")}
                  value={draft.full_name}
                  onChange={(e) => setDraft({ ...draft, full_name: e.target.value })}
                />
              </Field>
              <Field label={tr("Tipo de usuario")}>
                <SimpleSelect
                  label={tr("Tipo de usuario")}
                  value={draft.role}
                  onChange={(role) =>
                    setDraft({ ...draft, role: role === "cliente" ? "cliente" : "planner" })
                  }
                  options={roleOptions()}
                />
              </Field>
              <Field label={tr("Email")}>
                <Input
                  aria-label={tr("Email")}
                  type="email"
                  disabled={draft.id !== null}
                  value={draft.email}
                  onChange={(e) => setDraft({ ...draft, email: e.target.value })}
                />
              </Field>
              <Field label={tr("Teléfono")}>
                <Input
                  aria-label={tr("Teléfono")}
                  value={draft.phone}
                  onChange={(e) => setDraft({ ...draft, phone: e.target.value })}
                />
              </Field>
              <Field
                label={
                  draft.id
                    ? tr("Nueva contraseña (opcional)")
                    : tr("Contraseña (mín. 8 caracteres)")
                }
                className="sm:col-span-2"
              >
                <Input
                  aria-label={tr("Contraseña")}
                  type="text"
                  autoComplete="off"
                  value={draft.password}
                  onChange={(e) => setDraft({ ...draft, password: e.target.value })}
                />
              </Field>
            </div>
          )}
          <DialogFooter>
            <Button disabled={!valid || save.isPending} onClick={() => draft && save.mutate(draft)}>
              {tr("Guardar")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
