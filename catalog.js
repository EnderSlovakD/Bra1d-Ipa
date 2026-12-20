const byId = id => document.getElementById(id);
const formats = new Map([["iphone", "IPA"], ["android", "APK"]]);
let platform = "iphone";
let catalog = null;
let page = 0;

function element(tag, className, text) {
  const node = document.createElement(tag);
  node.className = className;
  node.textContent = text;
  return node;
}

function downloadHref(app) {
  const format = formats.get(app?.platform);
  if (!format) return null;
  if (app.downloadUrl !== undefined) {
    try {
      const url = new URL(app.downloadUrl);
      if (url.protocol === "https:" && !url.username && !url.password) return url.href;
    } catch {}
    return null;
  }
  if (typeof app.file === "string" && /^[a-z0-9][a-z0-9._ -]*$/i.test(app.file) &&
      app.file.toUpperCase().endsWith("." + format)) {
    return "./apps/" + app.platform + "/" + encodeURIComponent(app.file);
  }
  return null;
}

function validApp(app) {
  return typeof app?.name === "string" && app.name.trim() &&
    typeof app.description === "string" && downloadHref(app) !== null;
}

function card(app) {
  const format = formats.get(app.platform);
  const article = element("article", "card", "");
  const icon = element("div", "app-icon", app.name.trim()[0].toUpperCase());
  icon.setAttribute("aria-hidden", "true");
  const bottom = element("div", "card-bottom", "");
  const link = element("a", "download", "Download");
  link.href = downloadHref(app);
  if (!app.downloadUrl) link.download = app.file;
  link.setAttribute("aria-label", "Download " + app.name + " (" + format + ")");
  bottom.append(element("span", "tag", format), link);
  article.append(icon, element("h3", "", app.name), element("p", "", app.description), bottom);
  return article;
}

function render() {
  const title = platform === "iphone" ? "iPhone" : "Android";
  byId("heading").textContent = title + " apps";
  if (!catalog) return;
  const query = byId("search").value.trim().toLowerCase();
  const matches = catalog.filter(app => app.platform === platform &&
    (app.name + " " + app.description).toLowerCase().includes(query));
  const limit = Number(byId("limit").value);
  const start = page * limit;
  const visible = matches.slice(start, start + limit);
  byId("count").textContent = matches.length ? (start + 1) + "–" + (start + visible.length) + " of " + matches.length : "0 apps";
  byId("grid").replaceChildren(...visible.map(card));
  if (!visible.length) {
    const message = query ? "No matching apps. Try another search." : "No " + title + " apps have been published yet.";
    byId("grid").append(element("p", "empty", message));
  }
  byId("pager").hidden = matches.length <= limit;
  byId("previous").disabled = page === 0;
  byId("next").disabled = start + limit >= matches.length;
}

function resetPage() { page = 0; render(); }
byId("search").addEventListener("input", resetPage);
byId("limit").addEventListener("change", resetPage);
byId("previous").onclick = () => { page--; render(); };
byId("next").onclick = () => { page++; render(); };
const platforms = document.querySelectorAll("[data-platform]");
let platformChosen = false;
function selectPlatform(value) {
  platform = value;
  for (const button of platforms) {
    button.setAttribute("aria-pressed", String(button.dataset.platform === value));
  }
  resetPage();
}
for (const button of platforms) {
  button.onclick = () => {
    platformChosen = true;
    selectPlatform(button.dataset.platform);
  };
}

function setTheme(theme) {
  document.documentElement.dataset.theme = theme;
  byId("theme").textContent = theme === "dark" ? "Light mode" : "Dark mode";
}
let initialTheme = "dark";
try { if (localStorage.getItem("bra1d-ipa-theme") === "light") initialTheme = "light"; } catch {}
setTheme(initialTheme);
byId("theme").onclick = () => {
  const theme = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
  setTheme(theme);
  try { localStorage.setItem("bra1d-ipa-theme", theme); } catch {}
};

async function loadJSON(file) {
  let response = await fetch("./json/" + file, { cache: "no-cache" });
  if (response.status === 404) response = await fetch("./" + file, { cache: "no-cache" });
  if (!response.ok) throw new Error("Could not load " + file);
  return response.json();
}

async function load() {
  try {
    const [apps, settings] = await Promise.all([loadJSON("apps.json"), loadJSON("settings.json")]);
    if (!Array.isArray(apps) || !apps.every(validApp)) throw new Error("Invalid catalog");
    const limits = settings.resultLimits;
    if (!Array.isArray(limits) || !limits.every(n => Number.isSafeInteger(n) && n > 0) ||
        !limits.includes(settings.defaultLimit)) throw new Error("Invalid result limits");
    for (const n of limits) byId("limit").add(new Option(String(n), String(n)));
    byId("limit").value = settings.defaultLimit;
    byId("limit").disabled = false;
    catalog = apps;
    const onlyAndroid = apps.length > 0 && apps.every(app => app.platform === "android");
    selectPlatform(!platformChosen && onlyAndroid ? "android" : platform);
  } catch {
    byId("count").textContent = "Catalog unavailable";
    byId("grid").replaceChildren(element("p", "empty", "The catalog could not be loaded. Refresh to try again."));
  }
}
load();
