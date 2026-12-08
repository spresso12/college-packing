"use client";
// One "Pay me back" box (Venmo username or Cash App $cashtag) with a link
// beside it. As you type, the link changes to open THAT profile in the app,
// so you can check it's really you before saving.
//   Venmo:    https://venmo.com/u/Maya-Lee
//   Cash App: https://cash.app/$mayalee
// Empty box → the link just opens the app.
import { useState } from "react";

const APPS = {
  venmo: {
    label: "Venmo",
    home: "https://venmo.com/",
    profile: (h: string) => `https://venmo.com/u/${encodeURIComponent(h)}`,
    clean: (v: string) => v.trim().replace(/^@/, ""),
  },
  cashtag: {
    label: "Cash App",
    home: "https://cash.app/",
    profile: (h: string) => `https://cash.app/$${encodeURIComponent(h)}`,
    clean: (v: string) => v.trim().replace(/^\$/, ""),
  },
} as const;

export function PayHandleField({
  name,
  defaultValue,
  placeholder,
}: {
  name: keyof typeof APPS;
  defaultValue: string;
  placeholder: string;
}) {
  const app = APPS[name];
  const [value, setValue] = useState(defaultValue);
  const handle = app.clean(value);
  return (
    <div className="flex items-center gap-2">
      <input
        name={name}
        value={value}
        onChange={(e) => setValue(e.target.value)}
        placeholder={placeholder}
        className="input flex-1 py-2"
        aria-label={`${app.label} ${name === "venmo" ? "username" : "cashtag"}`}
      />
      <a
        href={handle ? app.profile(handle) : app.home}
        target="_blank"
        rel="noreferrer"
        className="text-xs font-semibold whitespace-nowrap text-brand-600"
      >
        {handle ? `Find in ${app.label} ↗` : `Open ${app.label} ↗`}
      </a>
    </div>
  );
}
