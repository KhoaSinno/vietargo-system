"use client";

import React, { createContext, useContext, useEffect, useState } from "react";
import { PUBLIC_DICT, type PublicLang } from "@/lib/i18n/public-dict";

interface PublicLangContextValue {
  lang: PublicLang;
  setLang: (next: PublicLang) => void;
  t: (typeof PUBLIC_DICT)[PublicLang];
}

const PublicLangContext = createContext<PublicLangContextValue>({
  lang: "vi",
  setLang: () => {},
  t: PUBLIC_DICT.vi,
});

export function PublicLangProvider({ children }: { children: React.ReactNode }) {
  const [lang, setLangState] = useState<PublicLang>("vi");

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem("va_public_lang");
      if (saved === "en" || saved === "vi") setLangState(saved);
    } catch {
      // ignore
    }
  }, []);

  const setLang = (next: PublicLang) => {
    setLangState(next);
    try {
      window.localStorage.setItem("va_public_lang", next);
    } catch {
      // ignore
    }
  };

  return (
    <PublicLangContext.Provider
      value={{
        lang,
        setLang,
        t: PUBLIC_DICT[lang],
      }}
    >
      {children}
    </PublicLangContext.Provider>
  );
}

export function usePublicLang() {
  return useContext(PublicLangContext);
}
