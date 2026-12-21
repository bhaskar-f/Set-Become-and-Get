/* Runs first on every page, and does nothing in a normal browser. Inside the Android and iPhone app it turns on the
   app design: app-shell.css and app-shell.js (top bar, bottom menu and the app's own screens). The website is unchanged. */
(() => {
  if (!navigator.userAgent.includes("SetBecomeGetApp")) return;
  const path = location.pathname.replace(/\/+$/, "") || "/";
  const root = document.documentElement;
  root.classList.add("in-app");
  // The admin desk, the exam screen and the game keep their own full screens.
  if (/^\/(admin|number-rush)(\/|$)/.test(path) || /\/exam\.html$/.test(path)) return;
  const KEY = "setbget_app_mode";
  const read = () => { try { return localStorage.getItem(KEY); } catch { return null; } };
  const mode = ["student", "tools"].includes(read()) ? read() : null;
  // Someone who chose "Work with files" starts at the tools. Sign-in links (/?auth=…) still open the home page.
  if (path === "/" && mode === "tools" && !location.search && !location.hash) { location.replace("/tools/"); return; }
  root.classList.add("app-shell");
  // Screens the app draws itself; the website's version of these pages is not built (see public-pages.js).
  const SCREENS = { "/": "today", "/services": "more", "/services/practice": "practice", "/notifications": "alerts", "/dashboard": "profile" };
  window.SetBGetApp = {
    mode,
    path,
    screen: SCREENS[path] || null,
    owns: (address) => address in SCREENS,
    setMode(next) { try { localStorage.setItem(KEY, next); } catch { /* storage unavailable */ } },
  };
  // Keep the website's own first paint out of sight until the app screen is ready (app-shell.js lifts this; it also
  // lifts it by itself after 2.5 seconds, so a slow or failed script never leaves a blank page).
  root.classList.add("app-booting");
  const hide = document.createElement("style");
  hide.textContent = "html.app-booting body{visibility:hidden!important}";
  document.head.append(hide);
  setTimeout(() => root.classList.remove("app-booting"), 2500);
  const style = document.createElement("link");
  style.rel = "stylesheet";
  style.href = "/app-shell.css";
  style.setAttribute("blocking", "render");
  const script = document.createElement("script");
  script.src = "/app-shell.js";
  script.async = false;
  document.head.append(style, script);
})();
