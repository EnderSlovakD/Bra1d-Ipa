const byId = id => document.getElementById(id);
let platform = "iphone";
let catalog = null;
let page = 0;

function element(tag, className, text) {
  const node = document.createElement(tag);
  node.className = className;
  node.textContent = text;
  return node;
}

function validApp(app) {
  return typeof app?.name === "string" && app.name.trim() &&
    typeof app.description === "string" && downloadOptions(app).length > 0;
}

const versionDialog = byId("version-dialog");
let previousFocus = null;
function optionLink(option, inDialog = false) {
  const link = element("a", inDialog ? "download version-download" : "download", "Download");
  link.href = option.href;
  if (option.file) link.download = option.file;
  if (inDialog && new URL(option.href, document.baseURI).origin !== location.origin) {
    link.target = "_blank";
    link.rel = "noopener noreferrer";
  }
  link.setAttribute("aria-label", "Download " + option.name + (option.developer ? " by " + option.developer : ""));
  return link;
}
function showVersions(app, trigger) {
  const options = downloadOptions(app);
  byId("dialog-title").textContent = app.name;
  byId("dialog-description").textContent = "Choose a version · " + formats.get(app.platform);
  const rows = options.map((option, index) => {
    const row = element("div", "version-row", "");
    row.style.animationDelay = Math.min(index, 6) * 35 + "ms";
    const icon = element("div", "app-icon version-icon", option.name[0].toUpperCase());
    icon.setAttribute("aria-hidden", "true");
    displayImage(icon, option.logo, option.name[0].toUpperCase());
    const info = element("div", "version-info", "");
    info.append(element("h3", "", option.name));
    const meta = [option.developer, option.version].filter(Boolean).join(" · ");
    if (meta) info.append(element("p", "version-meta", meta));
    const link = optionLink(option, true);
    row.append(icon, info, link);
    return row;
  });
  byId("version-list").replaceChildren(...rows);
  previousFocus = trigger;
  versionDialog.showModal();
  byId("dialog-close").focus();
}
byId("dialog-close").onclick = () => versionDialog.close();
versionDialog.addEventListener("click", event => {
  if (event.target === versionDialog) {
    const r = versionDialog.getBoundingClientRect();
    if (event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom) versionDialog.close();
  }
});
versionDialog.addEventListener("close", () => { previousFocus?.focus(); previousFocus = null; });

function card(app) {
  const format = formats.get(app.platform);
  const article = element("article", "card", "");
  const icon = element("div", "app-icon", app.name.trim()[0].toUpperCase());
  icon.setAttribute("aria-hidden", "true");
  displayImage(icon, app.logo, app.name.trim()[0].toUpperCase());
  const bottom = element("div", "card-bottom", "");
  const options = downloadOptions(app);
  bottom.append(element("span", "tag", format));
  if (options.length === 1) {
    bottom.append(optionLink(options[0]));
  } else if (options.length > 1) {
    const button = element("button", "download", "Download");
    button.type = "button";
    button.setAttribute("aria-label", "Choose from " + options.length + " download versions for " + app.name + " (" + format + ")");
    button.setAttribute("aria-haspopup", "dialog");
    button.onclick = () => showVersions(app, button);
    bottom.append(button);
  }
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
  byId("grid").replaceChildren(...visible.map((app, index) => {const node=card(app);node.style.animationDelay=Math.min(index,8)*28+"ms";return node;}));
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
  const help = byId("ipa-help");
  if (help) help.hidden = value !== "iphone";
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

const themePicker = byId("theme-picker");
const themeOptions = document.querySelectorAll("[data-theme-value]");
function setTheme(theme, save = false) {
  const chosen = theme === "light" ? "light" : "dark";
  document.documentElement.dataset.theme = chosen;
  for (const option of themeOptions) option.setAttribute("aria-pressed", String(option.dataset.themeValue === chosen));
  if (save) {
    try { localStorage.setItem("bra1d-ipa-theme", chosen); } catch {}
  }
}
let initialTheme = "dark";
try { initialTheme = localStorage.getItem("bra1d-ipa-theme") || "dark"; } catch {}
setTheme(initialTheme);
for (const option of themeOptions) {
  option.onclick = () => setTheme(option.dataset.themeValue, true);
}
document.addEventListener("click", event => {
  if (themePicker.open && !themePicker.contains(event.target)) themePicker.open = false;
});
document.addEventListener("keydown", event => {
  if (event.key === "Escape" && themePicker.open) {
    themePicker.open = false;
    byId("theme-summary").focus();
  }
});

async function load() {
  try {
    const [apps, settings] = await Promise.all([readAppsCatalog(), readCatalogFile("settings.json")]);
    if (!Array.isArray(apps) || !apps.every(validApp)) throw new Error("Invalid catalog");
    applyBranding(settings);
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
