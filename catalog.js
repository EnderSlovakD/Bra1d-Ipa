const byId = id => document.getElementById(id);
const formats = new Map([["iphone", "IPA"], ["android", "APK"]]);
let platform = "iphone";
let catalog = null;
let page = 0;
const selectedApps = new Set();
// The selection survives search, platform changes and pagination.
let visibleApps = [];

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

function formatOf(app) { return formats.get(app.platform); }

function makeDownloadLink(app, text, bulk = false) {
  const format = formatOf(app);
  const link = element("a", "download", text);
  link.href = downloadHref(app);
  if (!app.downloadUrl) link.download = app.file;
  if (bulk) {
    // Cross-origin download attributes can be ignored by browsers. Keep the
    // catalog open if an external server sends the user to a download page.
    link.download = !app.downloadUrl ? app.file : "";
    if (new URL(link.href, document.baseURI).origin !== location.origin) {
      link.target = "_blank";
      link.rel = "noopener noreferrer";
    }
  }
  link.setAttribute("aria-label", "Download " + app.name + " (" + format + ")");
  return link;
}

function updateSelection() {
  const count = selectedApps.size;
  byId("selected-count").textContent = count + " selected";
  byId("clear-selection").disabled = count === 0;
  byId("download-selected").disabled = count === 0;
  byId("bulk-list").hidden = count === 0;
  if (count === 0) byId("bulk-list").open = false;
  const pageCount = visibleApps.filter(app => selectedApps.has(app)).length;
  const toggle = byId("select-page");
  toggle.disabled = visibleApps.length === 0;
  toggle.checked = visibleApps.length > 0 && pageCount === visibleApps.length;
  toggle.indeterminate = pageCount > 0 && pageCount < visibleApps.length;

  const rows = [...selectedApps].map(app => {
    const row = element("li", "selected-row", "");
    const name = element("span", "selected-name", app.name + " (" + formatOf(app) + ")");
    const actions = element("div", "selected-actions", "");
    const remove = element("button", "remove-selection", "Remove");
    remove.type = "button";
    remove.setAttribute("aria-label", "Remove " + app.name + " (" + formatOf(app) + ") from selection");
    remove.onclick = () => { selectedApps.delete(app); clearBulkMessage(); render(); };
    actions.append(makeDownloadLink(app, "Download", true), remove);
    row.append(name, actions);
    return row;
  });
  byId("selected-list").replaceChildren(...rows);
}

function clearBulkMessage() {
  byId("bulk-status").hidden = true;
  byId("bulk-status").textContent = "";
}

byId("select-page").addEventListener("change", () => {
  const select = byId("select-page").checked;
  for (const app of visibleApps) {
    if (select) selectedApps.add(app);
    else selectedApps.delete(app);
  }
  clearBulkMessage();
  render();
});
byId("clear-selection").onclick = () => {
  selectedApps.clear();
  clearBulkMessage();
  render();
};
byId("download-selected").onclick = () => {
  if (!selectedApps.size) return;
  const files = [...selectedApps];
  byId("bulk-list").open = true;
  // Trigger the original download links during the user's explicit click.
  // Browsers may require approval for multiple downloads or block new tabs.
  // The selected-file list remains available as a manual fallback.
  const links = files.map(app => makeDownloadLink(app, "Download", true));
  for (const link of links) {
    link.hidden = true;
    document.body.append(link);
    link.click();
    link.remove();
  }
  const status = byId("bulk-status");
  status.textContent = "Requested " + files.length + " downloads. If your browser blocks any, allow multiple downloads or use the individual links below.";
  status.hidden = false;
};

function card(app) {
  const format = formats.get(app.platform);
  const article = element("article", "card", "");
  const icon = element("div", "app-icon", app.name.trim()[0].toUpperCase());
  icon.setAttribute("aria-hidden", "true");
  displayImage(icon, app.logo, app.name.trim()[0].toUpperCase());
  const bottom = element("div", "card-bottom", "");
  const link = makeDownloadLink(app, "Download");
  const selectLabel = element("label", "app-select", "");
  const checkbox = document.createElement("input");
  checkbox.type = "checkbox";
  checkbox.checked = selectedApps.has(app);
  checkbox.setAttribute("aria-label", "Select " + app.name + " (" + format + ")");
  article.classList.toggle("is-selected", checkbox.checked);
  checkbox.addEventListener("change", () => {
    if (checkbox.checked) selectedApps.add(app);
    else selectedApps.delete(app);
    article.classList.toggle("is-selected", checkbox.checked);
    clearBulkMessage();
    updateSelection();
  });
  selectLabel.append(checkbox, element("span", "", "Select"));
  bottom.append(element("span", "tag", format), link);
  article.append(selectLabel, icon, element("h3", "", app.name), element("p", "", app.description), bottom);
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
  visibleApps = visible;
  byId("count").textContent = matches.length ? (start + 1) + "–" + (start + visible.length) + " of " + matches.length : "0 apps";
  byId("grid").replaceChildren(...visible.map(card));
  if (!visible.length) {
    const message = query ? "No matching apps. Try another search." : "No " + title + " apps have been published yet.";
    byId("grid").append(element("p", "empty", message));
  }
  byId("pager").hidden = matches.length <= limit;
  byId("previous").disabled = page === 0;
  byId("next").disabled = start + limit >= matches.length;
  updateSelection();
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

async function load() {
  try {
    const [apps, settings] = await Promise.all([readCatalogFile("apps.json"), readCatalogFile("settings.json")]);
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
