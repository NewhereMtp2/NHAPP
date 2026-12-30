import { useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";
import { toast } from "sonner";

import {
  type AnswerValue,
  QuestionField,
  hasAnswer,
  initialAnswer,
  initialOtherText,
} from "@/components/onboarding/question-field";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { type TranslationKey, useTranslation } from "@/i18n";
import { track } from "@/lib/analytics";
import { errorMessage } from "@/lib/errors";
import {
  type OnboardingKey,
  useAnswerOnboarding,
  useMe,
  useOfferRecommendations,
  useOnboarding,
  useProfile,
  useRecommendations,
  useUpdateProfile,
} from "@/lib/queries";

// A1 onboarding (ADR-091): A1-3 welcome → A1-4..8 one question per screen → A1-9 plan
// d'installation. Every answer is saved on « Suivant », so leaving and coming back resumes on the
// first unanswered question (`next_key`, server-derived). `?q=<key>` edits one question from
// « Mon profil » and returns there.
const KEYS: OnboardingKey[] = [
  "arrival_month",
  "situation",
  "districts",
  "languages",
  "priority_needs",
];

export default function OnboardingRoute() {
  const state = useOnboarding();
  const profile = useProfile();
  const [params] = useSearchParams();
  const editKey = params.get("q") as OnboardingKey | null;
  // Porte B activation (B-4, ADR-093): only Q1 + Q5, skipping what is already answered.
  const only = (params.get("only") ?? "")
    .split(",")
    .filter((k): k is OnboardingKey => KEYS.includes(k as OnboardingKey));

  if (state.isPending || profile.isPending) {
    return <Skeleton className="mx-auto h-72 max-w-xl" />;
  }
  if (!state.data || !profile.data) return null;

  if (editKey && KEYS.includes(editKey)) {
    return <QuestionStep key={editKey} questionKey={editKey} mode="edit" />;
  }
  if (only.length) {
    const answered = new Set(
      state.data.questions.filter((q) => q.answered).map((q) => q.key),
    );
    const pending = only.filter((k) => !answered.has(k));
    return <ActivationFlow keys={pending} />;
  }
  return <Flow startKey={state.data.next_key as OnboardingKey | null} />;
}

function ActivationFlow({ keys }: { keys: OnboardingKey[] }) {
  const navigate = useNavigate();
  const [index, setIndex] = useState(0);
  const done = index >= keys.length;
  useEffect(() => {
    // The rest of A1 comes later (B3 matching or the A1 banner), never asked twice.
    if (done) navigate("/app/registrations", { replace: true });
  }, [done, navigate]);
  if (done) return null;
  const key = keys[index];
  return (
    <QuestionStep
      key={key}
      questionKey={key}
      mode="flow"
      scope={keys}
      onBack={index > 0 ? () => setIndex(index - 1) : undefined}
      onDone={() => setIndex(index + 1)}
    />
  );
}

function Flow({ startKey }: { startKey: OnboardingKey | null }) {
  const { data: state } = useOnboarding();
  // Fresh start → welcome screen; resume → straight to the pending question; done → the plan.
  const [step, setStep] = useState<"welcome" | OnboardingKey | "plan">(
    startKey === null
      ? "plan"
      : state?.answered_count === 0
        ? "welcome"
        : startKey,
  );

  if (step === "welcome") {
    return <Welcome onStart={() => setStep(startKey ?? "plan")} />;
  }
  if (step === "plan") return <Plan />;

  const index = KEYS.indexOf(step);
  return (
    <QuestionStep
      key={step}
      questionKey={step}
      mode="flow"
      onBack={index > 0 ? () => setStep(KEYS[index - 1]) : undefined}
      onDone={(next) => setStep(next ?? "plan")}
    />
  );
}

function Welcome({ onStart }: { onStart: () => void }) {
  const { t } = useTranslation();
  const profile = useProfile();
  const update = useUpdateProfile();
  const me = useMe();
  // Without a name, the account is created with the start of the email address (identity.py):
  // ask for the first name rather than show that to other members (ADR-112).
  const stored = profile.data?.display_name?.trim() ?? "";
  const name = stored === me.data?.email.split("@")[0] ? "" : stored;

  return (
    <Card className="mx-auto max-w-xl space-y-5 p-6 shadow-sm">
      <h1 className="font-serif text-3xl">
        {name
          ? t("onboarding.welcome.title", { name })
          : t("onboarding.welcome.titleNoName")}
      </h1>
      <p>{t("onboarding.welcome.sub")}</p>
      <p className="font-mono text-xs uppercase tracking-wide text-muted-foreground">
        {t("onboarding.welcome.duration")}
      </p>
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          const given = String(
            new FormData(e.currentTarget).get("display_name") ?? "",
          ).trim();
          if (!name && given) {
            update.mutate({ display_name: given }, { onSettled: onStart });
          } else {
            onStart();
          }
        }}
      >
        {!name && (
          <div className="space-y-1">
            <Label htmlFor="onboarding-name">
              {t("onboarding.welcome.nameLabel")}
            </Label>
            <Input
              id="onboarding-name"
              name="display_name"
              required
              autoComplete="given-name"
            />
          </div>
        )}
        <Button type="submit" className="w-full" disabled={update.isPending}>
          {t("onboarding.welcome.start")}
        </Button>
      </form>
    </Card>
  );
}

function QuestionStep({
  questionKey,
  mode,
  onBack,
  onDone,
  scope,
}: {
  questionKey: OnboardingKey;
  mode: "flow" | "edit";
  /** Porte B activation subset (ADR-093): progress over these keys, source `activation_b1`. */
  scope?: OnboardingKey[];
  onBack?: () => void;
  onDone?: (next: OnboardingKey | null) => void;
}) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const profile = useProfile();
  const answer = useAnswerOnboarding();
  const [value, setValue] = useState<AnswerValue>(() =>
    initialAnswer(questionKey, profile.data),
  );
  const [otherText, setOtherText] = useState(() =>
    initialOtherText(questionKey, profile.data),
  );
  const index = KEYS.indexOf(questionKey);
  const optional = questionKey === "districts";

  function save(skipped: boolean) {
    answer.mutate(
      {
        key: questionKey,
        value: skipped ? undefined : value,
        otherText: skipped ? undefined : otherText,
        skipped,
        source:
          mode === "edit"
            ? "profile"
            : scope
              ? "activation_b1"
              : "onboarding_a1",
      },
      {
        onSuccess: (state) => {
          track(
            skipped
              ? "onboarding_question_skipped"
              : "onboarding_question_answered",
            {
              question_key: questionKey,
              screen: scope ? "B-4" : `A1-${4 + index}`,
            },
          );
          if (mode === "edit") {
            toast.success(t("profile.contact.saved"));
            navigate("/app/profile");
            return;
          }
          if (scope) {
            onDone?.(null);
            return;
          }
          // Next = the first unanswered question after this one, else any left, else done.
          const pending = state.questions
            .filter((q) => !q.answered)
            .map((q) => q.key);
          const after = pending.find(
            (k) => KEYS.indexOf(k as OnboardingKey) > index,
          );
          onDone?.((after ?? pending[0] ?? null) as OnboardingKey | null);
        },
        onError: (err) =>
          toast.error(errorMessage(err) || t("onboarding.saveFailed")),
      },
    );
  }

  return (
    <Card className="mx-auto max-w-xl space-y-5 p-6 shadow-sm">
      {mode === "flow" && (
        <Progress
          current={(scope ? scope.indexOf(questionKey) : index) + 1}
          total={scope ? scope.length : KEYS.length}
        />
      )}
      <h1 className="font-serif text-2xl">
        {t(`onboarding.q.${questionKey}` as TranslationKey)}
      </h1>
      <QuestionField
        questionKey={questionKey}
        value={value}
        onChange={setValue}
        otherText={otherText}
        onOtherText={setOtherText}
      />
      <div className="flex flex-wrap items-center gap-2 pt-2">
        {mode === "flow" && onBack && (
          <Button
            type="button"
            variant="ghost"
            onClick={onBack}
            disabled={answer.isPending}
          >
            {t("onboarding.back")}
          </Button>
        )}
        {mode === "edit" && (
          <Button type="button" variant="ghost" asChild>
            <Link to="/app/profile">{t("onboarding.back")}</Link>
          </Button>
        )}
        <div className="ml-auto flex gap-2">
          {optional && (
            <Button
              type="button"
              variant="outline"
              onClick={() => save(true)}
              disabled={answer.isPending}
            >
              {t("onboarding.skip")}
            </Button>
          )}
          <Button
            type="button"
            onClick={() => save(false)}
            disabled={!hasAnswer(value, otherText) || answer.isPending}
          >
            {mode === "edit" ? t("onboarding.save") : t("onboarding.next")}
          </Button>
        </div>
      </div>
    </Card>
  );
}

function Progress({ current, total }: { current: number; total: number }) {
  const { t } = useTranslation();
  return (
    <div className="space-y-1">
      <p className="font-mono text-xs uppercase tracking-wide text-muted-foreground">
        {t("onboarding.progress", { current, total })}
      </p>
      <div
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={total}
        aria-valuenow={current}
        className="h-1.5 w-full overflow-hidden rounded-full bg-secondary"
      >
        <div
          className="h-full rounded-full bg-primary transition-all"
          style={{ width: `${(current / total) * 100}%` }}
        />
      </div>
    </div>
  );
}

// A1-9: up to 3 picks — an event and Services & produits — each with its reason.
function Plan() {
  const { t } = useTranslation();
  const events = useRecommendations();
  const offers = useOfferRecommendations();
  const picks = [
    ...(events.data ?? []).slice(0, 1).map((r) => ({
      id: r.event_id,
      title: r.summary.title,
      reason: r.reason,
      to: `/app/events/${r.summary.slug}`,
    })),
    ...(offers.data ?? []).slice(0, 2).map((r) => ({
      id: r.offer_id,
      title: r.summary.title,
      reason: r.reason,
      to: "/app/offers",
    })),
  ];
  const loading = events.isPending || offers.isPending;

  return (
    <div className="mx-auto max-w-xl space-y-5">
      <header className="space-y-1">
        <h1 className="font-serif text-3xl">{t("onboarding.plan.title")}</h1>
        <p className="text-muted-foreground">{t("onboarding.plan.sub")}</p>
      </header>
      {loading ? (
        <Skeleton className="h-40" />
      ) : picks.length === 0 ? (
        <Card className="p-5 text-sm">{t("onboarding.plan.empty")}</Card>
      ) : (
        <ul className="space-y-3">
          {picks.map((p) => (
            <li key={p.id}>
              <Card className="flex items-center gap-4 p-4 shadow-sm">
                <div className="min-w-0 flex-1">
                  <p className="font-semibold">{p.title}</p>
                  <p className="text-sm text-muted-foreground">{p.reason}</p>
                </div>
                <Button asChild variant="outline" size="sm">
                  <Link to={p.to}>{t("onboarding.plan.see")}</Link>
                </Button>
              </Card>
            </li>
          ))}
        </ul>
      )}
      <Button asChild className="w-full">
        <Link to="/app">{t("onboarding.plan.continue")}</Link>
      </Button>
    </div>
  );
}
