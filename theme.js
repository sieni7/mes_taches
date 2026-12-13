/* Applique le thème avant le premier rendu pour éviter un flash clair. */
"use strict";

(function () {
  const KEY = "taches.theme.v1";
  const SETTINGS_KEY = "taches.parametres.v1";
  const CHOICES = ["auto", "light", "dark"];
  const ACCENTS = ["indigo", "ocean", "sapin", "prune", "terracotta", "rose"];
  const LIGHT_COLOR = "#f4f6ff";
  const DARK_COLOR = "#080f25";

  function systemDark() {
    try {
      return window.matchMedia("(prefers-color-scheme: dark)").matches;
    } catch {
      return false;
    }
  }

  function read() {
    try {
      const value = localStorage.getItem(KEY);
      return CHOICES.includes(value) ? value : "auto";
    } catch {
      return "auto";
    }
  }

  function resolve(preference) {
    if (preference === "light" || preference === "dark") return preference;
    return systemDark() ? "dark" : "light";
  }

  function apply(preference) {
    const resolved = resolve(preference);
    const root = document.documentElement;
    root.dataset.theme = resolved;
    root.style.colorScheme = resolved;

    const meta = document.getElementById("theme-color");
    if (meta) {
      meta.setAttribute("content", resolved === "dark" ? DARK_COLOR : LIGHT_COLOR);
    }
    return resolved;
  }

  function readAccent() {
    try {
      const raw = localStorage.getItem(SETTINGS_KEY);
      const data = raw ? JSON.parse(raw) : null;
      const accent = data && typeof data === "object" ? data.accent : null;
      return ACCENTS.includes(accent) ? accent : "indigo";
    } catch {
      return "indigo";
    }
  }

  function applyAccent(accent) {
    const value = ACCENTS.includes(accent) ? accent : "indigo";
    document.documentElement.dataset.accent = value;
    return value;
  }

  function set(preference) {
    if (!CHOICES.includes(preference)) return read();
    try {
      localStorage.setItem(KEY, preference);
    } catch {
      // Le thème reste appliqué ; le choix ne survivra pas au rechargement.
    }
    apply(preference);
    return preference;
  }

  const preference = read();
  apply(preference);
  applyAccent(readAccent());

  try {
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const onChange = () => {
      if (read() === "auto") apply("auto");
    };
    if (typeof media.addEventListener === "function") {
      media.addEventListener("change", onChange);
    } else if (typeof media.addListener === "function") {
      media.addListener(onChange);
    }
  } catch {
    // matchMedia indisponible : on conserve le dernier thème appliqué.
  }

  window.TodoTheme = { KEY, SETTINGS_KEY, CHOICES, ACCENTS, read, readAccent, resolve, apply, applyAccent, set };
})();
