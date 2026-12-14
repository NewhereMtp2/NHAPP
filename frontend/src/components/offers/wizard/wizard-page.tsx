import { Loader2, Trash2 } from "lucide-react";
import { useSearchParams } from "react-router";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { type TranslationKey, useTranslation } from "@/i18n";
import { errorMessage } from "@/lib/errors";
import {
  useCreateOfferDraft,
  useDeleteOfferDraft,
  useOfferDraft,
  useOfferDrafts,
  useWizardSettings,
} from "@/lib/queries";
import { useFormat } from "@/lib/use-format";

import { ControlledSelect, OfferWizard, StepType } from "./offer-wizard";
import {
  SCOPE_KINDS,
  type Scope,
  blankState,
  fromSaved,
  scopeOf,
  switchKind,
} from "./wizard-state";

// The wizard's page (ADR-102), shared by /partner/create and /admin/create. The draft id lives
// in the URL (`?draft=`), so a reload or another device lands on the same draft. An admin first
// chooses who the offer is for: New Here, or a partner.

const NEWHERE = "newhere";

export function WizardPage({
  partnerId,
  moderated,
  partners,
}: {
  partnerId: string | null; // fixed for a partner; admin → chosen below
  moderated: boolean;
  partners?: { id: string; name: string }[]; // admin only: who to publish for
}) {
  const { t } = useTranslation();
  const [params, setParams] = useSearchParams();
  const draftId = params.get("draft");
  // ?scope=events | offers: the page the partner came from decides which kinds are offered.
  const scopeParam = params.get("scope");
  const scope: Scope | null =
    scopeParam === "events" || scopeParam === "offers" ? scopeParam : null;
  const chosen = partners ? params.get("for") : null;
  const owner = partners
    ? chosen && chosen !== NEWHERE
      ? chosen
      : null
    : partnerId;

  const draft = useOfferDraft(draftId);
  const effectiveOwner = draftId ? (draft.data?.partner_id ?? null) : owner;
  const settings = useWizardSettings(
    effectiveOwner,
    !draftId || draft.isSuccess,
  );
  const allDrafts = useOfferDrafts(owner, !draftId);
  const scopedDrafts = (allDrafts.data ?? []).filter((d) => {
    const kindScope = scopeOf(fromSaved(d.state).type);
    return !scope || !kindScope || kindScope === scope;
  });
  const create = useCreateOfferDraft();
  const remove = useDeleteOfferDraft();
  const f = useFormat();

  const open = (id: string) => {
    const next = new URLSearchParams(params);
    next.set("draft", id);
    setParams(next);
  };
  const restart = () => {
    const next = new URLSearchParams(params);
    next.delete("draft");
    setParams(next);
  };

  const header = (
    <header className="space-y-1">
      <h1 className="font-serif text-3xl">{t("wizard.title")}</h1>
      <p className="text-muted-foreground">{t("wizard.subtitle")}</p>
    </header>
  );

  if (draftId) {
    if (draft.isError)
      return (
        <div className="space-y-4">
          {header}
          <p className="text-destructive">{errorMessage(draft.error)}</p>
          <Button variant="outline" onClick={restart}>
            {t("wizard.another")}
          </Button>
        </div>
      );
    if (!draft.data || !settings.data)
      return <Loader2 className="mx-auto size-6 animate-spin" />;
    return (
      <div className="space-y-6">
        {header}
        <OfferWizard
          key={draftId}
          draftId={draftId}
          initial={fromSaved(
            draft.data.state,
            settings.data.default_address ?? "",
          )}
          settings={settings.data}
          moderated={moderated}
          onRestart={restart}
          onOpenDraft={open}
        />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {header}
      {partners && (
        <div className="max-w-sm space-y-1.5">
          <Label htmlFor="wz-for">{t("wizard.publishAs")}</Label>
          <ControlledSelect
            id="wz-for"
            value={chosen ?? NEWHERE}
            options={[
              { value: NEWHERE, label: t("wizard.newHere") },
              ...partners.map((p) => ({ value: p.id, label: p.name })),
            ]}
            onChange={(v) => {
              const next = new URLSearchParams(params);
              next.set("for", v);
              setParams(next);
            }}
          />
        </div>
      )}

      {scopedDrafts.length > 0 && (
        <section className="space-y-2">
          <h2 className="font-semibold">{t("wizard.drafts")}</h2>
          <ul className="grid gap-2 sm:grid-cols-2">
            {scopedDrafts.map((d) => {
              const st = fromSaved(d.state);
              return (
                <li key={d.id}>
                  <Card className="flex items-center justify-between gap-2 p-3">
                    <button
                      type="button"
                      className="min-h-11 flex-1 text-left"
                      onClick={() => open(d.id)}
                    >
                      <b className="block">
                        {st.title || t("wizard.untitled")}
                      </b>
                      <small className="text-muted-foreground">
                        {st.type
                          ? t(`wizard.kind.${st.type}` as TranslationKey)
                          : "—"}{" "}
                        · {f.dateTime(d.updated_at)}
                      </small>
                    </button>
                    <Button
                      size="icon"
                      variant="ghost"
                      aria-label={t("wizard.deleteDraft")}
                      onClick={() =>
                        remove.mutate(d.id, {
                          onError: (err) => toast.error(errorMessage(err)),
                        })
                      }
                    >
                      <Trash2 className="size-4" />
                    </Button>
                  </Card>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      <Card className="space-y-5 p-5 shadow-sm sm:p-7">
        <StepType
          value=""
          kinds={scope ? SCOPE_KINDS[scope] : undefined}
          onPick={(kind) => {
            if (create.isPending) return;
            const state = {
              ...switchKind(
                blankState(settings.data?.default_address ?? ""),
                kind,
              ),
              step: 1,
            };
            create.mutate(
              { partner_id: owner, state },
              {
                onSuccess: (d) => open(d.id),
                onError: (err) => toast.error(errorMessage(err)),
              },
            );
          }}
        />
      </Card>
    </div>
  );
}
