"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState, type FormEvent } from "react";
import { UploadIllustration } from "@/components/illustrations";
import { Button, buttonStyles } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Alert, Spinner } from "@/components/ui/feedback";
import {
  BookIcon,
  CalendarIcon,
  CheckIcon,
  ExerciseIcon,
  ExternalIcon,
  FileIcon,
  LinkIcon,
  PlayIcon,
  SparkIcon,
  TrashIcon,
  UploadIcon,
} from "@/components/ui/icons";
import { ActionsMenu } from "@/components/ui/menu";
import { useT } from "@/i18n/client";
import {
  formatMb,
  hostOf,
  isVideoUrl,
  MAX_SOURCE_BYTES,
  safeFileName,
  SOURCE_ACCEPT,
  sourceKindOf,
  type SourceRef,
} from "@/lib/study";
import { createClient } from "@/lib/supabase/client";
import type { PlanOutput, SourceRow } from "./types";

const SELECT = "id, topic_id, kind, title, storage_path, external_url, status, error, page_count, size_bytes, created_at";

/**
 * Fuentes de la materia: archivos (PDF, Word) y enlaces.
 * variant "onboarding": la primera pantalla de una materia nueva.
 * variant "manage": la pestaña Fuentes.
 */
export function SourcesPanel({
  variant,
  subjectId,
  subjectName,
  initial,
  plan,
  refs,
}: {
  variant: "onboarding" | "manage";
  subjectId: string;
  subjectName: string;
  userId: string;
  initial: SourceRow[];
  plan: PlanOutput | null;
  refs: unknown[];
}) {
  const dict = useT();
  const t = dict.sources;
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);
  const [items, setItems] = useState(initial);
  const [uploading, setUploading] = useState<{ name: string; index: number; total: number } | null>(null);
  const [errors, setErrors] = useState<string[]>([]);
  const [dragging, setDragging] = useState(false);
  const [link, setLink] = useState("");
  const [linkError, setLinkError] = useState<string | null>(null);
  const [addingLink, setAddingLink] = useState(false);
  const [organizing, setOrganizing] = useState(false);
  const [confirmReorganize, setConfirmReorganize] = useState(false);

  const files = items.filter((s) => s.storage_path);
  const busy = plan?.status === "pending" || plan?.status === "processing";
  const planReady = plan?.status === "ready";
  const newSince = planReady ? files.filter((s) => s.created_at > plan.created_at).length : 0;
  const usage = useMemo(() => {
    const map = new Map<string, number>();
    for (const r of refs as SourceRef[]) if (r?.material_id) map.set(r.material_id, (map.get(r.material_id) ?? 0) + 1);
    return map;
  }, [refs]);

  async function uploadAll(list: FileList | File[]) {
    const all = [...list];
    if (!all.length || uploading) return;
    const problems: string[] = [];
    let index = 0;
    for (const file of all) {
      index++;
      const kind = sourceKindOf(file);
      if (!kind) {
        problems.push(t.unsupported(file.name));
        continue;
      }
      if (file.size > MAX_SOURCE_BYTES) {
        problems.push(t.tooBig(file.name));
        continue;
      }
      setUploading({ name: file.name, index, total: all.length });
      try {
        const id = crypto.randomUUID();
        const path = `${subjectId}/${id}/${safeFileName(file.name, kind === "pdf" ? "archivo.pdf" : "archivo.docx")}`;
        const { data: row, error: insertErr } = await supabase
          .from("materials")
          .insert({
            id,
            subject_id: subjectId,
            kind,
            title: file.name.replace(/\.(pdf|docx)$/i, ""),
            storage_path: path,
            mime_type: file.type || null,
            size_bytes: file.size,
          })
          .select(SELECT)
          .single();
        if (insertErr) throw insertErr;
        const { error: uploadErr } = await supabase.storage
          .from("materials")
          .upload(path, file, { contentType: file.type || undefined });
        if (uploadErr) {
          await supabase.from("materials").delete().eq("id", id);
          throw uploadErr;
        }
        setItems((prev) => [...prev, row]);
      } catch (e) {
        problems.push(t.uploadFailed(file.name, e instanceof Error ? e.message : ""));
      }
    }
    setUploading(null);
    setErrors(problems);
    router.refresh();
  }

  async function addLink(e: FormEvent) {
    e.preventDefault();
    setLinkError(null);
    const raw = link.trim();
    let url: URL;
    try {
      url = new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`);
      if (!url.hostname.includes(".")) throw new Error();
    } catch {
      return setLinkError(t.linkInvalid);
    }
    setAddingLink(true);
    const { data: row, error } = await supabase
      .from("materials")
      .insert({
        subject_id: subjectId,
        kind: isVideoUrl(url.href) ? "video_url" : "link",
        title: hostOf(url.href),
        external_url: url.href,
      })
      .select(SELECT)
      .single();
    setAddingLink(false);
    if (error) return setLinkError(t.linkFailed(error.message));
    setItems((prev) => [...prev, row]);
    setLink("");
    router.refresh();
  }

  async function remove(source: SourceRow): Promise<string | null> {
    if (source.storage_path) {
      const { error } = await supabase.storage.from("materials").remove([source.storage_path]);
      if (error) return dict.materials.deleteFileFailed(error.message);
    }
    const { error } = await supabase.from("materials").delete().eq("id", source.id);
    if (error) return dict.materials.deleteFailed(error.message);
    setItems((prev) => prev.filter((x) => x.id !== source.id));
    router.refresh();
    return null;
  }

  async function open(source: SourceRow) {
    if (source.external_url) return window.open(source.external_url, "_blank", "noopener");
    const { data } = await supabase.storage.from("materials").createSignedUrl(source.storage_path!, 60 * 60);
    if (data?.signedUrl) window.open(data.signedUrl, "_blank", "noopener");
  }

  async function organize() {
    setConfirmReorganize(false);
    setOrganizing(true);
    setErrors([]);
    const { error } = await supabase.rpc("request_subject_organization", { p_subject: subjectId });
    if (error) {
      setOrganizing(false);
      return setErrors([error.message]);
    }
    try {
      await fetch("/api/resumenes", { method: "POST" });
    } catch {
      // Sin red: lo toma el worker programado.
    }
    router.push(`/materias/${subjectId}?vista=modulos`);
    router.refresh();
  }

  const dropzone = (
    <label
      onDragOver={(e) => {
        if (uploading) return;
        e.preventDefault();
        setDragging(true);
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDragging(false);
        if (e.dataTransfer.files?.length) void uploadAll(e.dataTransfer.files);
      }}
      className={`relative flex flex-[3_1_380px] flex-col items-center justify-center gap-3 rounded-[26px] border-[1.5px] border-dashed px-6 text-center transition-colors ${
        variant === "onboarding" ? "py-10" : "py-7"
      } ${
        uploading
          ? "cursor-wait border-line-strong bg-surface"
          : dragging
            ? "cursor-copy border-accent bg-accent-soft"
            : "cursor-pointer border-line-strong bg-subtle hover:border-accent hover:bg-surface"
      } has-[input:focus-visible]:outline-2 has-[input:focus-visible]:outline-offset-2 has-[input:focus-visible]:outline-accent`}
    >
      {uploading ? (
        <>
          <span className="flex size-12 items-center justify-center rounded-full bg-hover text-accent-text">
            <Spinner className="size-5" />
          </span>
          <span className="max-w-full truncate font-medium">{t.uploading(uploading.name)}</span>
          <span className="text-[13px] text-muted">
            {uploading.total > 1 ? `${uploading.index} / ${uploading.total} · ` : ""}
            {dict.materials.dontClose}
          </span>
        </>
      ) : (
        <>
          {variant === "onboarding" && items.length === 0 ? (
            <UploadIllustration />
          ) : (
            <span className="flex size-12 items-center justify-center rounded-full bg-hover text-accent-text">
              <UploadIcon size={21} />
            </span>
          )}
          <span className="font-display text-[21px] leading-tight">{dragging ? t.dropActive : t.dropTitle}</span>
          <span className="text-[13px] text-muted">{t.dropHint}</span>
          <span className={buttonStyles({ variant: "secondary", size: "sm", className: "pointer-events-none mt-1" })}>
            {t.choose}
          </span>
        </>
      )}
      <input
        type="file"
        multiple
        accept={SOURCE_ACCEPT}
        className="sr-only"
        disabled={!!uploading}
        onChange={(e) => {
          if (e.target.files?.length) void uploadAll(e.target.files);
          e.target.value = "";
        }}
      />
    </label>
  );

  const linkForm = (
    <form
      onSubmit={addLink}
      className="flex flex-[2_1_280px] flex-col gap-3 rounded-[26px] border border-line bg-surface p-6"
      noValidate
    >
      <span className="flex items-center gap-2.5 font-display text-[19px]">
        <LinkIcon size={19} className="text-accent-text" />
        {t.linkTitle}
      </span>
      <span className="text-[13.5px] text-muted">{t.linkHint}</span>
      <label htmlFor={`link-${subjectId}`} className="sr-only">
        {t.linkLabel}
      </label>
      <div className="mt-auto flex gap-2">
        <input
          id={`link-${subjectId}`}
          type="url"
          inputMode="url"
          placeholder="https://"
          value={link}
          onChange={(e) => setLink(e.target.value)}
          aria-invalid={!!linkError}
          aria-describedby={linkError ? `link-error-${subjectId}` : undefined}
          className="h-11 min-w-0 flex-1 rounded-full border border-line-strong bg-bg px-4 text-sm text-fg placeholder:text-faint focus-visible:outline-2 focus-visible:outline-accent"
        />
        <Button type="submit" variant="secondary" loading={addingLink} disabled={!link.trim()}>
          {t.linkAdd}
        </Button>
      </div>
      {linkError && (
        <p id={`link-error-${subjectId}`} role="alert" className="text-[13px] text-danger-text">
          {linkError}
        </p>
      )}
    </form>
  );

  const list = items.length > 0 && (
    <ul className="flex flex-col gap-2">
      {items.map((s) => (
        <SourceItem key={s.id} source={s} uses={usage.get(s.id) ?? 0} onOpen={() => void open(s)} onRemove={() => remove(s)} />
      ))}
    </ul>
  );

  const errorAlert = errors.length > 0 && (
    <Alert
      title={dict.materials.errorTitle}
      action={
        <Button size="sm" variant="secondary" onClick={() => setErrors([])}>
          {dict.common.gotIt}
        </Button>
      }
    >
      {errors.map((e, i) => (
        <span key={i} className="block">
          {e}
        </span>
      ))}
    </Alert>
  );

  const organizeButton = (
    <Button
      variant={planReady ? "secondary" : "primary"}
      icon={<SparkIcon size={17} />}
      loading={organizing}
      loadingText={dict.common.oneMoment}
      disabled={files.length === 0 || busy || !!uploading}
      onClick={() => (planReady ? setConfirmReorganize(true) : void organize())}
      className={planReady ? "" : "h-12 px-7 text-[15px]"}
    >
      {planReady ? t.reorganize : t.organize}
    </Button>
  );

  const reorganizeDialog = (
    <Dialog
      open={confirmReorganize}
      onClose={() => setConfirmReorganize(false)}
      title={t.reorganizeTitle}
      description={t.reorganizeBody}
    >
      <div className="flex justify-end gap-2">
        <Button variant="ghost" onClick={() => setConfirmReorganize(false)}>
          {dict.common.cancel}
        </Button>
        <Button variant="primary" icon={<SparkIcon size={16} />} onClick={() => void organize()}>
          {t.reorganize}
        </Button>
      </div>
    </Dialog>
  );

  if (variant === "onboarding") {
    return (
      <section className="flex flex-col gap-7">
        <ol className="flex flex-wrap items-center gap-2.5 text-[13px] text-muted" aria-label={t.stepsLabel}>
          {t.steps.map((step, i) => (
            <li key={step} className="flex items-center gap-2.5">
              {i > 0 && <span aria-hidden="true" className="h-px w-7 bg-line-strong" />}
              <span
                aria-current={i === 0 ? "step" : undefined}
                className={`inline-flex items-center gap-2 rounded-full py-1 pl-1 pr-3 ${
                  i === 0 ? "bg-accent font-semibold text-accent-fg" : ""
                }`}
              >
                <span
                  className={`flex size-5 items-center justify-center rounded-full text-[11.5px] ${
                    i === 0 ? "bg-accent-fg text-accent" : "border border-line-strong"
                  }`}
                >
                  {i + 1}
                </span>
                {step}
              </span>
            </li>
          ))}
        </ol>

        <div className="flex flex-col gap-3">
          <h1 className="font-display text-[38px] font-normal leading-[1.08] tracking-tight sm:text-[44px]">
            {t.onboardingTitle}
            <em className="text-s">{subjectName}</em>
          </h1>
          <p className="max-w-[640px] text-base text-muted">{t.onboardingBody}</p>
        </div>

        <div className="flex flex-wrap gap-4">
          {dropzone}
          {linkForm}
        </div>
        {errorAlert}

        {items.length > 0 && (
          <section aria-labelledby="sumadas" className="flex flex-col gap-3">
            <h2 id="sumadas" className="text-sm font-medium text-muted">
              {dict.count.sources(items.length)}
            </h2>
            {list}
          </section>
        )}

        <ul className="grid gap-3 sm:grid-cols-3">
          {(
            [
              [BookIcon, t.promise.modules],
              [ExerciseIcon, t.promise.exercises],
              [CalendarIcon, t.promise.dates],
            ] as const
          ).map(([Icon, p]) => (
            <li key={p.title} className="flex flex-col gap-2.5 rounded-[22px] border border-line bg-subtle p-5">
              <span className="flex size-10 items-center justify-center rounded-[13px] bg-s-cover text-s">
                <Icon size={19} />
              </span>
              <span className="font-display text-[19px]">{p.title}</span>
              <span className="text-[13.5px] leading-relaxed text-muted">{p.body}</span>
            </li>
          ))}
        </ul>

        <div className="flex flex-wrap items-center justify-between gap-4 border-t border-line pt-5">
          <p className="max-w-[520px] text-[13.5px] text-muted">{files.length ? t.footerNote : t.footerNeedsFile}</p>
          {organizeButton}
        </div>
      </section>
    );
  }

  return (
    <section className="flex flex-col gap-5">
      {errorAlert}
      <div className="overflow-hidden rounded-[24px] border border-line bg-surface">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-line px-5 py-4">
          <h2 className="flex-1 font-display text-[22px]">{dict.count.sources(items.length)}</h2>
          <span className="text-[13.5px] text-muted">{t.manageHint}</span>
        </div>
        {items.length > 0 ? (
          <ul className="flex flex-col">
            {items.map((s) => (
              <SourceItem
                key={s.id}
                source={s}
                uses={usage.get(s.id) ?? 0}
                flat
                onOpen={() => void open(s)}
                onRemove={() => remove(s)}
              />
            ))}
          </ul>
        ) : (
          <p className="px-5 py-6 text-sm text-muted">{t.noneYet}</p>
        )}
      </div>

      <div className="flex flex-wrap gap-4">
        {dropzone}
        {linkForm}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-4 rounded-[24px] border border-line bg-subtle px-6 py-5">
        <span className="flex min-w-[240px] flex-1 flex-col gap-1">
          <span className="font-display text-[19px]">
            {planReady ? (newSince ? t.newSinceTitle(newSince) : t.organizedTitle) : t.organizeTitle}
          </span>
          <span className="text-[13.5px] text-muted">
            {planReady ? t.reorganizeHint : files.length ? t.footerNote : t.footerNeedsFile}
          </span>
        </span>
        {organizeButton}
      </div>
      {reorganizeDialog}
    </section>
  );
}

function SourceItem({
  source: s,
  uses,
  flat,
  onOpen,
  onRemove,
}: {
  source: SourceRow;
  uses: number;
  flat?: boolean;
  onOpen: () => void;
  onRemove: () => Promise<string | null>;
}) {
  const dict = useT();
  const t = dict.sources;
  const [confirming, setConfirming] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [removeError, setRemoveError] = useState<string | null>(null);

  const look =
    s.kind === "pdf"
      ? { Icon: FileIcon, tone: "celeste", label: "PDF" }
      : s.kind === "document"
        ? { Icon: FileIcon, tone: "turquesa", label: "Word" }
        : s.kind === "video_url"
          ? { Icon: PlayIcon, tone: "arena", label: t.kindVideo }
          : { Icon: LinkIcon, tone: "salvia", label: t.kindLink };

  const meta = s.external_url
    ? [look.label, hostOf(s.external_url)]
    : [look.label, s.page_count ? dict.count.pages(s.page_count) : null, s.size_bytes ? formatMb(s.size_bytes) : null];

  const status = s.external_url
    ? null
    : s.status === "failed"
      ? { tone: "text-danger-text", text: s.error ?? t.statusFailed }
      : s.status === "ready"
        ? { tone: "text-accent-text", text: uses ? t.usedIn(uses) : t.statusReady, ok: true }
        : { tone: "text-muted", text: t.statusPending };

  return (
    <li
      className={
        flat
          ? "flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-line px-5 py-3.5 last:border-b-0"
          : "flex flex-wrap items-center gap-x-4 gap-y-2 rounded-[20px] border border-line bg-surface px-4 py-3"
      }
    >
      <span data-subject={look.tone} className="flex size-11 shrink-0 items-center justify-center rounded-[14px] bg-s-cover text-s">
        <look.Icon size={20} />
      </span>
      <span className="flex min-w-[180px] flex-1 flex-col">
        <span className="truncate font-medium">{s.title}</span>
        <span className="truncate text-[13px] text-muted">{meta.filter(Boolean).join(" · ")}</span>
      </span>
      {status && (
        <span className={`flex items-center gap-1.5 text-[13px] ${status.tone}`}>
          {"ok" in status && <CheckIcon size={14} />}
          {status.text}
        </span>
      )}
      <span className="flex items-center gap-1">
        <Button size="sm" variant="ghost" icon={<ExternalIcon size={15} />} onClick={onOpen}>
          {t.open}
        </Button>
        <ActionsMenu
          label={dict.common.optionsFor(s.title)}
          items={[
            {
              label: t.remove,
              icon: <TrashIcon size={16} />,
              danger: true,
              onSelect: () => {
                setRemoveError(null);
                setConfirming(true);
              },
            },
          ]}
        />
      </span>
      <Dialog open={confirming} onClose={() => setConfirming(false)} title={dict.common.deleteTitle(s.title)} description={t.removeWarning}>
        {removeError && (
          <p role="alert" className="text-sm text-danger-text">
            {removeError}
          </p>
        )}
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={() => setConfirming(false)}>
            {dict.common.cancel}
          </Button>
          <Button
            variant="danger"
            loading={removing}
            loadingText={dict.common.deleting}
            onClick={async () => {
              setRemoving(true);
              const err = await onRemove();
              setRemoving(false);
              if (err) setRemoveError(err);
              else setConfirming(false);
            }}
          >
            {t.removeConfirm}
          </Button>
        </div>
      </Dialog>
    </li>
  );
}
