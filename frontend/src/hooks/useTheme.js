import { useCallback, useLayoutEffect, useState } from "react";

const KEY = "mingle-theme";
function savedTheme() {
  try {
    const theme = localStorage.getItem(KEY);
    if (theme === "dark" || theme === "light") return theme;
  } catch {
    // Storage is blocked, so use the default.
  }
  return "dark";
}

export function useTheme() {
  const [theme, setTheme] = useState(savedTheme);
  useLayoutEffect(() => {
    document.documentElement.dataset.theme = theme;
    document
      .querySelector('meta[name="theme-color"]')
      ?.setAttribute("content", theme === "dark" ? "#0e0c16" : "#f6f4fa");
  }, [theme]);
  const toggleTheme = useCallback(() => {
    setTheme((current) => {
      const next = current === "dark" ? "light" : "dark";
      try {
        localStorage.setItem(KEY, next);
      } catch {
        // The choice still applies to this visit.
      }
      return next;
    });
  }, []);
  return { theme, toggleTheme };
}
