import { CalendarHeart, Camera, Users } from "lucide-react";
import { useRef } from "react";
import type { Wedding } from "@/lib/queries";
import { WEDDING_STATUSES, labelOf } from "@/lib/labels";
import { useSignedUrls } from "@/lib/media";
import { daysUntil, formatDate } from "@/lib/rules";
import { tr } from "@/lib/i18n";
import { useCouplePhotoUpload } from "@/components/wedding/couple-photo";

/** The couple's photo as a full-width cover with the wedding's name and date on it; brand gold when there is no photo. */
export function WeddingCover({ wedding, canEdit }: { wedding: Wedding; canEdit: boolean }) {
  const path = wedding.couple_photo_path;
  const { data } = useSignedUrls(path ? [path] : []);
  const url = path ? data?.[path] : undefined;
  const left = daysUntil(wedding.wedding_date);
  return (
    <section
      data-testid="wedding-cover"
      className="relative isolate -mx-4 mb-6 flex h-[150px] items-end overflow-hidden bg-linear-to-br from-gold to-gold-deep sm:mx-0 sm:h-[240px] sm:rounded-2xl"
    >
      {url && (
        <img
          src={url}
          alt={tr("Foto de {0}", { 0: wedding.name })}
          fetchPriority="high"
          width={1600}
          height={480}
          className="absolute inset-0 -z-20 size-full object-cover"
        />
      )}
      <div
        aria-hidden
        className="absolute inset-0 -z-10 bg-linear-to-t from-black/60 to-transparent"
      />
      {canEdit && <CoverPhotoButton wedding={wedding} />}
      <div className="min-w-0 flex-1 p-4 text-white sm:p-7">
        <p className="mb-1 text-xs tracking-[0.2em] text-white/85 uppercase">
          {labelOf(WEDDING_STATUSES, wedding.status)}
        </p>
        <h1 className="truncate text-3xl text-white sm:text-5xl">{wedding.name}</h1>
        <div className="mt-1 flex flex-wrap items-center gap-x-5 gap-y-1 text-sm text-white/80 sm:mt-2">
          <span className="flex items-center gap-1.5">
            <CalendarHeart className="size-4" /> {formatDate(wedding.wedding_date)}
          </span>
          <span className="hidden items-center gap-1.5 sm:flex">
            <Users className="size-4" /> {wedding.guests ?? "—"} {tr("invitados")}
          </span>
          {left >= 0 && <span>{tr("Faltan {0} días", { 0: left })}</span>}
        </div>
      </div>
    </section>
  );
}

function CoverPhotoButton({ wedding }: { wedding: Wedding }) {
  const input = useRef<HTMLInputElement>(null);
  const upload = useCouplePhotoUpload(wedding);
  const label = wedding.couple_photo_path
    ? tr("Cambiar foto de los novios")
    : tr("Subir foto de los novios");
  return (
    <>
      <input
        ref={input}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (file) upload.mutate(file);
        }}
      />
      <button
        type="button"
        aria-label={label}
        title={label}
        disabled={upload.isPending}
        onClick={() => input.current?.click()}
        className="absolute top-3 right-3 flex size-9 items-center justify-center rounded-full border border-white/60 bg-black/35 text-white transition-colors hover:bg-black/55 focus-visible:ring-2 focus-visible:ring-white focus-visible:outline-hidden disabled:opacity-60"
      >
        <Camera className="size-4" />
      </button>
    </>
  );
}
