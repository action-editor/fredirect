import { announce } from "@react-aria/live-announcer";
import { type FormEvent, useId, useState } from "react";
import { useTranslations } from "use-intl";
import { useFieldLeft } from "@/components/email-hint";
import { emailFieldProblemCode, suggestEmailFix } from "@/lib/email/hints";

/**
 * Sign-in: a 6-digit code by email (the default) or a password for people who
 * set one. Every path ends at /api/auth/* setting the session cookie; the form
 * then navigates to `next`. The newsletter box goes with the email step and
 * with creating an account by password (lib/newsletter).
 */

type Props = {
  next: string;
  /** Whether the newsletter box starts ticked. */
  initialUpdates: boolean;
};

type Stage = "email" | "code" | "password" | "confirm";

const MIN_PASSWORD = 8;
const SITE = "fredirect";

async function postJson(
  url: string,
  body: Record<string, unknown>,
): Promise<{ ok: boolean; status: number; data: Record<string, unknown> }> {
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
    body: JSON.stringify(body),
  });
  let data: Record<string, unknown> = {};
  try {
    data = (await res.json()) as Record<string, unknown>;
  } catch {
    // Not JSON (a proxy error page); the status is enough.
  }
  return { ok: res.ok, status: res.status, data };
}

function errorText(data: Record<string, unknown>, fallback: string): string {
  return typeof data.error === "string" && data.error ? data.error : fallback;
}

const text = "text-gray-11";
const link = "text-sky-11 font-semibold underline-offset-2 hover:underline";
const input =
  "block w-full rounded-xl border border-gray-7 bg-gray-2 px-4 py-3 text-gray-12 placeholder:text-gray-10 focus:border-sky-8 focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-8";
const primary =
  "block w-full py-4 px-6 rounded-xl bg-sky-9 text-black font-bold text-center disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-11";
const errorBox = "mb-4 text-2 text-red-12 bg-red-2 border border-red-7 rounded-xl px-4 py-3";
const noticeBox = "mb-4 text-2 text-gray-11 bg-gray-2 border border-gray-6 rounded-xl px-4 py-3";

export function AppLoginForm({ next, initialUpdates }: Props) {
  const t = useTranslations("login.form");
  const tHints = useTranslations("statusText.emailHints");
  const ids = {
    email: useId(),
    emailHint: useId(),
    code: useId(),
    password: useId(),
    updates: useId(),
  };
  const [stage, setStage] = useState<Stage>("email");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [createAccount, setCreateAccount] = useState(false);
  const [updates, setUpdates] = useState(initialUpdates);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Hints under the email field show once the person leaves it, and hide again while they type.
  const emailHints = useFieldLeft();
  const emailLeft = emailHints.left;
  const emailProblemCode = emailLeft ? emailFieldProblemCode(email) : null;
  const emailProblem = emailProblemCode ? tHints(emailProblemCode) : null;
  const emailFix = emailLeft && !emailProblem ? suggestEmailFix(email) : null;

  const ctx = { next, site: SITE, updates };

  const run = async (work: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await work();
    } catch {
      setError(t("genericError"));
    } finally {
      setBusy(false);
    }
  };

  /**
   * Enter pressed without leaving the field: if the address has a likely typo the person has
   * not been shown, show the suggestion and hold this one submit. The next press goes through.
   */
  const fixNotYetShown = (): boolean => {
    if (emailLeft || !suggestEmailFix(email)) return false;
    emailHints.show();
    return true;
  };

  const sendCode = (event: FormEvent) => {
    event.preventDefault();
    void run(async () => {
      if (fixNotYetShown()) return;
      const { ok, data } = await postJson("/api/auth/otp/send", { email, ...ctx });
      if (!ok) {
        setError(errorText(data, t("sendFailed")));
        return;
      }
      const sent = t("codeSent", { email: email.trim() });
      setNotice(sent);
      // The form swaps to the code step: say so to a screen reader too (React Aria).
      announce(sent, "polite");
      setCode("");
      setStage("code");
    });
  };

  const verifyCode = (event: FormEvent) => {
    event.preventDefault();
    void run(async () => {
      const { ok, data } = await postJson("/api/auth/otp/verify", { email, token: code, ...ctx });
      if (!ok) {
        setError(errorText(data, t("codeWrong")));
        return;
      }
      window.location.assign(typeof data.next === "string" ? data.next : next);
    });
  };

  const submitPassword = (event: FormEvent) => {
    event.preventDefault();
    if (password.length < MIN_PASSWORD) {
      setError(t("passwordTooShort", { min: MIN_PASSWORD }));
      return;
    }
    void run(async () => {
      if (createAccount && fixNotYetShown()) return;
      const { ok, data } = await postJson("/api/auth/password", {
        mode: createAccount ? "sign-up" : "sign-in",
        email,
        password,
        ...ctx,
      });
      if (!ok) {
        setError(errorText(data, t("passwordWrong")));
        return;
      }
      if (data.pending === "confirm_email") {
        setNotice(t("confirmEmail"));
        setStage("confirm");
        return;
      }
      window.location.assign(typeof data.next === "string" ? data.next : next);
    });
  };

  const emailField = (
    <div className="mb-4">
      <label htmlFor={ids.email} className={`block text-2 font-semibold mb-1 ${text}`}>
        {t("emailLabel")}
      </label>
      <input
        id={ids.email}
        type="email"
        name="email"
        autoComplete="email"
        required
        value={email}
        onChange={(e) => {
          setEmail(e.target.value);
          emailHints.onType();
        }}
        onBlur={() => emailHints.onLeave()}
        placeholder="you@example.com"
        aria-invalid={emailProblem ? true : undefined}
        aria-describedby={emailProblem || emailFix ? ids.emailHint : undefined}
        className={input}
      />
      {emailProblem ? (
        <p id={ids.emailHint} role="alert" className="mt-2 text-2 text-red-11">
          {emailProblem}
        </p>
      ) : emailFix ? (
        <p id={ids.emailHint} className={`mt-2 text-2 ${text}`}>
          {t.rich("didYouMean", {
            suggestion: emailFix,
            fix: (chunks) => (
              <button
                type="button"
                className={link}
                onClick={() => {
                  setEmail(emailFix);
                  emailHints.onType();
                }}
              >
                {chunks}
              </button>
            ),
          })}
        </p>
      ) : null}
    </div>
  );

  const updatesBox = (
    <div className="mb-6 flex items-start gap-3">
      <input
        id={ids.updates}
        type="checkbox"
        name="updates"
        value="1"
        checked={updates}
        onChange={(e) => setUpdates(e.target.checked)}
        className="mt-1 size-4 accent-sky-9"
      />
      <label htmlFor={ids.updates} className={`text-2 ${text}`}>
        {t("updatesLabel")}
      </label>
    </div>
  );

  return (
    <div className="text-left">
      {/* Both regions stay mounted so screen readers announce what appears in them. */}
      <div role="alert">{error ? <p className={errorBox}>{error}</p> : null}</div>
      <div aria-live="polite">
        {notice && stage !== "email" ? <p className={noticeBox}>{notice}</p> : null}
      </div>

      {stage === "email" ? (
        <form onSubmit={sendCode}>
          {emailField}
          {updatesBox}
          <button type="submit" disabled={busy} className={primary}>
            {busy ? t("sending") : t("emailMeCode")}
          </button>
          <p className={`mt-6 text-2 text-center ${text}`}>
            <button
              type="button"
              onClick={() => {
                setError(null);
                setStage("password");
              }}
              className={link}
            >
              {t("usePassword")}
            </button>
          </p>
        </form>
      ) : null}

      {stage === "code" ? (
        <form onSubmit={verifyCode}>
          <div className="mb-4">
            <label htmlFor={ids.code} className={`block text-2 font-semibold mb-1 ${text}`}>
              {t("codeLabel")}
            </label>
            <input
              id={ids.code}
              type="text"
              name="token"
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="[0-9]*"
              maxLength={10}
              required
              // biome-ignore lint/a11y/noAutofocus: the code field is the only thing to do on this step
              autoFocus
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
              placeholder="123456"
              className={`${input} tracking-[0.3em] text-center text-4`}
            />
          </div>
          <button type="submit" disabled={busy || code.length < 6} className={primary}>
            {busy ? t("signingIn") : t("signIn")}
          </button>
          <p className={`mt-6 text-2 text-center ${text}`}>
            {t("noEmail")}{" "}
            <button type="button" onClick={sendCode} disabled={busy} className={link}>
              {t("sendAnother")}
            </button>
            {" · "}
            <button
              type="button"
              onClick={() => {
                setError(null);
                setNotice(null);
                setStage("email");
              }}
              className={link}
            >
              {t("changeEmail")}
            </button>
          </p>
        </form>
      ) : null}

      {stage === "password" ? (
        <form onSubmit={submitPassword}>
          {emailField}
          <div className="mb-4">
            <label htmlFor={ids.password} className={`block text-2 font-semibold mb-1 ${text}`}>
              {t("passwordLabel")}
            </label>
            <input
              id={ids.password}
              type="password"
              name="password"
              autoComplete={createAccount ? "new-password" : "current-password"}
              minLength={MIN_PASSWORD}
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className={input}
            />
            {createAccount ? (
              <p className={`mt-1 text-1 ${text}`}>{t("passwordHint", { min: MIN_PASSWORD })}</p>
            ) : null}
          </div>
          {createAccount ? updatesBox : null}
          <button type="submit" disabled={busy} className={primary}>
            {busy ? t("pleaseWait") : createAccount ? t("createAccount") : t("signIn")}
          </button>
          <p className={`mt-4 text-2 text-center ${text}`}>
            {createAccount ? t("havePassword") : t("noPasswordYet")}{" "}
            <button
              type="button"
              onClick={() => {
                setError(null);
                setCreateAccount((v) => !v);
              }}
              className={link}
            >
              {createAccount ? t("signIn") : t("createAccount")}
            </button>
          </p>
          <p className={`mt-2 text-2 text-center ${text}`}>
            <button
              type="button"
              onClick={() => {
                setError(null);
                setStage("email");
              }}
              className={link}
            >
              {t("emailCodeInstead")}
            </button>
          </p>
        </form>
      ) : null}

      {stage === "confirm" ? (
        <p className={`text-2 text-center ${text}`}>
          {t("confirmBody")}{" "}
          <button
            type="button"
            onClick={() => {
              setError(null);
              setNotice(null);
              setCreateAccount(false);
              setStage("password");
            }}
            className={link}
          >
            {t("signIn")}
          </button>
        </p>
      ) : null}
    </div>
  );
}
