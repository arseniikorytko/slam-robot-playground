import { applyTheme, type Theme } from "./theme.ts";

/** Connects the Dark and Bright buttons. The browser remembers the choice. */
export function setUpThemeSwitch(): void {
  const buttons = document.querySelectorAll<HTMLButtonElement>("[data-set-theme]");

  function choose(theme: Theme): void {
    applyTheme(theme);
    for (const button of buttons) button.setAttribute("aria-pressed", String(button.dataset.setTheme === theme));
  }

  for (const button of buttons) {
    button.addEventListener("click", () => {
      const theme = button.dataset.setTheme as Theme;
      choose(theme);
      localStorage.setItem("theme", theme);
    });
  }
  // A small script in index.html already read the saved theme, before the page appeared.
  choose(document.documentElement.dataset.theme === "bright" ? "bright" : "dark");
}
