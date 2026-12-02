import { useTranslations } from "use-intl";
import { useState } from "react";
import { SiteMark } from "@/components/site/brand";

const SIGN_IN_HREF = "/login?next=%2Fapp";

export function FredirectSignup() {
  const t = useTranslations("appPages.fredirectSignup");
  const [accepted, setAccepted] = useState(false);
  const [needAccept, setNeedAccept] = useState(false);

  const go = (href: string) => {
    if (!accepted) {
      setNeedAccept(true);
      return;
    }
    window.location.assign(href);
  };

  return (
    <div className="dark min-h-screen bg-gray-1 text-gray-12 antialiased">
      <div className="max-w-md mx-auto px-4 py-24">
        <p className="text-6 font-extrabold tracking-tight mb-3 text-center">
          <a href="/">
            <SiteMark />
          </a>
        </p>
        <h1 className="text-7 font-extrabold tracking-tight mb-3 text-center">{t("title")}</h1>
        <p className="text-gray-11 mb-8 text-center">{t("intro")}</p>
        <label className="flex gap-3 items-start text-2 text-gray-11 mb-4">
          <input
            type="checkbox"
            className="mt-1"
            checked={accepted}
            onChange={(e) => {
              setAccepted(e.target.checked);
              if (e.target.checked) setNeedAccept(false);
            }}
          />
          <span>
            {t.rich("agree", {
              terms: (c) => (
                <a className="text-sky-11 font-semibold" href="/terms">
                  {c}
                </a>
              ),
            })}
          </span>
        </label>
        {needAccept ? <p className="mb-4 text-2 text-red-12">{t("needAccept")}</p> : null}
        <button
          type="button"
          onClick={() => go(SIGN_IN_HREF)}
          className="block w-full py-4 px-6 rounded-xl bg-sky-9 text-black font-bold text-center"
        >
          {t("signUp")}
        </button>
        <button
          type="button"
          onClick={() => go(SIGN_IN_HREF)}
          className="block w-full mt-3 py-3 px-6 rounded-xl border border-gray-6 text-gray-11 font-semibold text-center"
        >
          {t("haveAccount")}
        </button>
      </div>
    </div>
  );
}
