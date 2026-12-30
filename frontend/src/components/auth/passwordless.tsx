import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useTranslation } from "@/i18n";
import { track } from "@/lib/analytics";
import { cn } from "@/lib/utils";
import { useAuth } from "@/providers/auth";

// Passwordless sign-in / sign-up (ADR-092). One email carries a magic link AND a 6-digit code
// (15 min, single use): the code covers a link opened on another device or in a mail app's
// in-app browser. Google is offered when configured. Shared by /register, /login and the consent
// fallback.

const CGU_URL =
  import.meta.env.VITE_CGU_URL ?? "https://www.newhere.fr/cgu.html";
// Terms of sale, ticked at a guest purchase (porte B, ADR-093).
export const CGV_URL =
  import.meta.env.VITE_TERMS_URL ?? "https://www.newhere.fr/cgv.html";
const PRIVACY_URL =
  import.meta.env.VITE_PRIVACY_URL ??
  "https://www.newhere.fr/confidentialite.html";
export const GOOGLE_ENABLED =
  import.meta.env.VITE_GOOGLE_AUTH_ENABLED === "true";

const RESEND_SECONDS = 30;
const MAX_ATTEMPTS = 5;

/** « J'ai 18 ans ou plus » + CGU. Controlled: the parent disables its buttons until both are on. */
export function ConsentFields({
  adult,
  terms,
  onChange,
  sale = false,
}: {
  adult: boolean;
  terms: boolean;
  onChange: (next: { adult: boolean; terms: boolean }) => void;
  /** Guest purchase (porte B, ADR-093): the second box is the CGV. */
  sale?: boolean;
}) {
  const { t } = useTranslation();
  return (
    <fieldset className="space-y-2 text-sm">
      <div className="flex items-start gap-2">
        <Checkbox
          id="consent-adult"
          checked={adult}
          onCheckedChange={(v) => onChange({ adult: v === true, terms })}
          className="mt-0.5"
        />
        <Label htmlFor="consent-adult" className="font-normal">
          {t("auth.consent.adult")}
        </Label>
      </div>
      <div className="flex items-start gap-2">
        <Checkbox
          id="consent-terms"
          checked={terms}
          onCheckedChange={(v) => onChange({ adult, terms: v === true })}
          className="mt-0.5"
        />
        <Label htmlFor="consent-terms" className="font-normal">
          {sale ? t("porteB.terms") : t("auth.consent.terms")}{" "}
          <span className="whitespace-nowrap text-muted-foreground">
            (
            <a
              href={sale ? CGV_URL : CGU_URL}
              target="_blank"
              rel="noreferrer"
              className="underline"
            >
              {sale ? t("porteB.cgv") : t("auth.consent.cgu")}
            </a>{" "}
            ·{" "}
            <a
              href={PRIVACY_URL}
              target="_blank"
              rel="noreferrer"
              className="underline"
            >
              {t("auth.consent.privacy")}
            </a>
            )
          </span>
        </Label>
      </div>
      {!(adult && terms) && (
        <p className="text-xs text-muted-foreground">
          {t("auth.consent.required")}
        </p>
      )}
    </fieldset>
  );
}

export function GoogleButton({
  disabled,
  className,
  guard,
}: {
  disabled?: boolean;
  className?: string;
  /** Checked on click; returning false stops there (e.g. consent boxes not ticked). */
  guard?: () => boolean;
}) {
  const { t } = useTranslation();
  const { signInWithGoogle } = useAuth();
  if (!GOOGLE_ENABLED) return null;
  return (
    <Button
      type="button"
      variant="outline"
      className={cn("w-full", className)}
      disabled={disabled}
      onClick={() => {
        if (guard && !guard()) return;
        track("signup_started", { method: "google" });
        void signInWithGoogle();
      }}
    >
      <img src="/google-g.svg" alt="" width={18} height={18} />
      {t("auth.google")}
    </Button>
  );
}

/**
 * Email step → code step. `onVerified` runs once GoTrue has a session (code typed here); a click
 * on the link instead lands on /auth/callback, which finishes the job.
 */
export function EmailCodeSignIn({
  disabled,
  displayName,
  initialEmail,
  onVerified,
}: {
  disabled?: boolean;
  displayName?: string;
  /** Prefilled address (porte B activation, ADR-093). */
  initialEmail?: string;
  onVerified: () => void | Promise<void>;
}) {
  const { t, locale } = useTranslation();
  const { requestEmailCode } = useAuth();
  const [email, setEmail] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function send(address: string) {
    setPending(true);
    setError(null);
    track("signup_started", { method: "email" });
    const { error } = await requestEmailCode(address, { locale, displayName });
    setPending(false);
    if (error) {
      setError(error);
      return;
    }
    setEmail(address);
  }

  if (email) {
    return (
      <EmailCodeStep
        email={email}
        displayName={displayName}
        onVerified={onVerified}
        onChangeEmail={() => setEmail(null)}
      />
    );
  }

  return (
    <form
      className="space-y-3"
      onSubmit={(e) => {
        e.preventDefault();
        const address = String(
          new FormData(e.currentTarget).get("email") ?? "",
        ).trim();
        if (address) void send(address);
      }}
    >
      <Input
        name="email"
        type="email"
        autoComplete="email"
        defaultValue={initialEmail}
        placeholder={t("field.email")}
        aria-label={t("field.email")}
        required
        disabled={disabled}
      />
      <Button type="submit" className="w-full" disabled={disabled || pending}>
        {pending ? "…" : t("auth.email.send")}
      </Button>
      {error && <p className="text-sm text-destructive">{error}</p>}
    </form>
  );
}

/** The code step alone, once the email has been sent. Mounting it starts the resend countdown. */
export function EmailCodeStep({
  email,
  displayName,
  note,
  onVerified,
  onChangeEmail,
}: {
  email: string;
  displayName?: string;
  note?: string;
  onVerified: () => void | Promise<void>;
  onChangeEmail: () => void;
}) {
  const { t, locale } = useTranslation();
  const { requestEmailCode, verifyEmailCode } = useAuth();
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [attempts, setAttempts] = useState(0);
  const [cooldown, setCooldown] = useState(RESEND_SECONDS);

  useEffect(() => {
    if (cooldown <= 0) return;
    const id = setTimeout(() => setCooldown((s) => s - 1), 1000);
    return () => clearTimeout(id);
  }, [cooldown]);

  async function resend() {
    setPending(true);
    setError(null);
    const { error } = await requestEmailCode(email, { locale, displayName });
    setPending(false);
    if (error) {
      setError(error);
      return;
    }
    setAttempts(0);
    setCooldown(RESEND_SECONDS);
  }

  async function verify(code: string) {
    setPending(true);
    setError(null);
    const { error } = await verifyEmailCode(email, code);
    if (error) {
      setPending(false);
      const next = attempts + 1;
      setAttempts(next);
      setError(
        next >= MAX_ATTEMPTS
          ? t("auth.email.tooManyAttempts")
          : /expired/i.test(error)
            ? t("auth.email.expired")
            : t("auth.email.wrongCode"),
      );
      return;
    }
    await onVerified();
    setPending(false);
  }

  const locked = attempts >= MAX_ATTEMPTS;
  return (
    <div className="space-y-3">
      <h2 className="font-semibold">{t("auth.email.checkInbox")}</h2>
      <p className="text-sm text-muted-foreground">
        {t("auth.email.sentTo", { email })}
      </p>
      {note && <p className="text-sm font-medium">{note}</p>}
      <form
        className="space-y-3"
        onSubmit={(e) => {
          e.preventDefault();
          const code = String(
            new FormData(e.currentTarget).get("code") ?? "",
          ).trim();
          if (code) void verify(code);
        }}
      >
        <Input
          name="code"
          inputMode="numeric"
          autoComplete="one-time-code"
          pattern="[0-9]{6}"
          maxLength={6}
          placeholder={t("auth.email.code")}
          aria-label={t("auth.email.code")}
          required
          disabled={locked}
        />
        <Button type="submit" className="w-full" disabled={pending || locked}>
          {pending ? "…" : t("auth.email.verify")}
        </Button>
      </form>
      {error && <p className="text-sm text-destructive">{error}</p>}
      <p className="text-xs text-muted-foreground">
        {t("auth.email.notReceived")}
      </p>
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={cooldown > 0 || pending}
          onClick={() => void resend()}
        >
          {cooldown > 0
            ? t("auth.email.resendIn", { s: cooldown })
            : t("auth.email.resend")}
        </Button>
        <Button type="button" variant="ghost" size="sm" onClick={onChangeEmail}>
          {t("auth.email.changeEmail")}
        </Button>
      </div>
    </div>
  );
}

/** Fallback when a signed-in identity has no account yet and no parked consent (ADR-092). */
export function ConsentForm({ onDone }: { onDone: () => void }) {
  const { t, locale } = useTranslation();
  const { giveConsent } = useAuth();
  const [c, setC] = useState({ adult: false, terms: false });
  const [pending, setPending] = useState(false);
  return (
    <div className="space-y-4">
      <h2 className="font-semibold">{t("auth.consent.title")}</h2>
      <ConsentFields adult={c.adult} terms={c.terms} onChange={setC} />
      <Button
        className="w-full"
        disabled={!(c.adult && c.terms) || pending}
        onClick={async () => {
          setPending(true);
          const roles = await giveConsent({
            adult_confirmed: true,
            terms_accepted: true,
            locale,
          });
          setPending(false);
          if (!roles.every((r) => r === "anonymous")) onDone();
        }}
      >
        {t("auth.consent.continue")}
      </Button>
    </div>
  );
}
