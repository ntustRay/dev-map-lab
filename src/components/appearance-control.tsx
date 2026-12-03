"use client";

import { useEffect, useState } from "react";
import {
  type Appearance,
  appearanceFrom,
  appearanceKey,
} from "../core/appearance";
import { Icon } from "./icons";

const choices = [
  { value: "system", label: "系統", icon: "monitor" },
  { value: "light", label: "淺色", icon: "sun" },
  { value: "dark", label: "深色", icon: "moon" },
] as const;

function applyAppearance(choice: Appearance) {
  if (choice === "system") delete document.documentElement.dataset.appearance;
  else document.documentElement.dataset.appearance = choice;
}

export function AppearanceControl() {
  const [choice, setChoice] = useState<Appearance>("system");
  useEffect(() => {
    setChoice(appearanceFrom(document.documentElement.dataset.appearance));
    function sync(event: StorageEvent) {
      if (
        event.storageArea !== window.localStorage ||
        (event.key !== null && event.key !== appearanceKey)
      )
        return;
      const next = appearanceFrom(event.newValue);
      applyAppearance(next);
      setChoice(next);
    }
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, []);

  function select(next: Appearance) {
    applyAppearance(next);
    setChoice(next);
    try {
      if (next === "system") localStorage.removeItem(appearanceKey);
      else localStorage.setItem(appearanceKey, next);
    } catch {
      // Storage may be unavailable. The current tab still uses the selection.
    }
  }

  return (
    <fieldset className="appearance-control">
      <legend className="mc-sr-only">顯示模式</legend>
      {choices.map(({ value, label, icon }) => (
        <label
          key={value}
          title={value === "system" ? "跟隨系統外觀" : `${label}模式`}
        >
          <input
            className="mc-sr-only"
            type="radio"
            name="appearance"
            value={value}
            checked={choice === value}
            onChange={() => select(value)}
          />
          <span className="appearance-option">
            <Icon name={icon} size={15} />
            {label}
          </span>
        </label>
      ))}
    </fieldset>
  );
}
