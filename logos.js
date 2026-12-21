"use strict";
const $ = id => document.getElementById(id);
let apps = [], settings = {}, brand = readBranding({});
let selected = 0;
let ready = false;
let pending = 0;
const dirtyPlatforms = new Set();
let settingsDirty = false;
let variantEdit = null;
let variantLogo = "";
let variantGeneration = 0;
let variantPending = false;
function message(text, type = "") {
  $("status").textContent = text;
  $("status").className = "status " + type;
}
function editFlag(kind, index = selected) {
  if (kind === "app") {
    const platform = apps[index]?.platform;
    if (platform) dirtyPlatforms.add(platform);
  } else settingsDirty = true;
}
function previewApp() {
  const app = apps[selected];
  $("app-name").textContent = app?.name || "No apps";
  $("app-url").value = app?.logo && !app.logo.startsWith("data:") ? app.logo : "";
  displayImage($("app-preview"), app?.logo, (app?.name?.trim()[0] || "?").toUpperCase());
  $("app-image-fields").hidden = !app;
  renderVersionEditor();
}
function previewBrand() {
  displayImage($("brand-preview"), brand.logo, "B");
  displayImage($("favicon-preview"), brand.favicon, "B");
  $("brand-preview").style.setProperty("--logo-size", brand.size + "px");
  $("brand-size").value = brand.size;
  $("brand-size-value").textContent = brand.size + " px";
  $("show-title").checked = brand.showTitle;
  $("title-preview").hidden = !brand.showTitle;
  $("brand-url").value = brand.logo.startsWith("data:") ? "" : brand.logo;
  $("favicon-url").value = brand.favicon.startsWith("data:") ? "" : brand.favicon;
  applyBranding({ branding: brand }); // favicon preview in the actual editor tab too
}
function assign(kind, value, index = selected) {
  if (kind === "app") {
    if (!apps[index]) return;
    if (value) apps[index].logo = value;
    else delete apps[index].logo;
    if (selected === index) previewApp();
  } else {
    brand[kind === "brand" ? "logo" : "favicon"] = value || "";
    brand.revision = Date.now();
    previewBrand();
  }
  editFlag(kind, index);
  message("Preview updated. Download the matching JSON file to publish this change.", "ok");
}
const accepted = /\.(png|jpe?g|webp|svg|ico)$/i;
async function rasterize(file, size) {
  if (!file || (!accepted.test(file.name) && !/^image\/(png|jpeg|webp|svg\+xml|x-icon|vnd\.microsoft\.icon)$/.test(file.type))) throw new Error("Choose a PNG, JPG, WebP, SVG or ICO image.");
  if (!file.size || file.size > 5 * 1024 * 1024) throw new Error("Choose an image smaller than 5 MB.");
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    if (!image.naturalWidth || !image.naturalHeight) throw new Error("Image has an invalid size.");
    const scale = Math.min(1, size / Math.max(image.naturalWidth, image.naturalHeight));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Image conversion unavailable.");
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL("image/png");
  } finally { URL.revokeObjectURL(url); }
}
function busy(value) {
  pending += value ? 1 : -1;
  $("save-apps-android").disabled = pending > 0;
  $("save-apps-iphone").disabled = pending > 0;
  $("save-settings").disabled = pending > 0;
}
const generations = { app: new Map(), brand: 0, favicon: 0 };
function nextGeneration(kind, index) {
  if (kind === "app") {
    const n = (generations.app.get(index) || 0) + 1;
    generations.app.set(index, n); return n;
  }
  return ++generations[kind];
}
function currentGeneration(kind, index, n) {
  return (kind === "app" ? generations.app.get(index) : generations[kind]) === n;
}
for (const kind of ["app", "brand", "favicon"]) {
  $(kind + "-file").addEventListener("change", async event => {
    const file = event.target.files[0];
    if (!file) return;
    const index = selected;
    const n = nextGeneration(kind, index);
    busy(true);
    message("Preparing image…");
    try {
      const png = await rasterize(file, kind === "favicon" ? 128 : 512);
      if (currentGeneration(kind, index, n)) assign(kind, png, index);
    } catch (error) {
      if (currentGeneration(kind, index, n)) message(error.message || "Could not read the image.", "error");
    } finally { event.target.value = ""; busy(false); }
  });
  $(kind + "-apply").addEventListener("click", async () => {
    const source = imageSource($(kind + "-url").value);
    if (!source || !source.startsWith("https:")) { message("Enter a valid HTTPS image URL.", "error"); return; }
    const index = selected;
    const n = nextGeneration(kind, index);
    const test = new Image();
    test.referrerPolicy = "no-referrer";
    busy(true);
    message("Checking image URL…");
    let timer;
    try {
      await Promise.race([
        new Promise((resolve, reject) => {
          test.onload = resolve;
          test.onerror = () => reject(new Error("The URL could not be loaded as an image. Try uploading a file instead."));
          test.src = source;
        }),
        new Promise((_, reject) => { timer = setTimeout(() => reject(new Error("Image request timed out. Try uploading a file instead.")), 12000); })
      ]);
      if (currentGeneration(kind, index, n)) assign(kind, source, index);
    } catch (error) {
      if (currentGeneration(kind, index, n)) message(error.message, "error");
    } finally { clearTimeout(timer); busy(false); }
  });
  $(kind + "-remove").addEventListener("click", () => {
    nextGeneration(kind, selected);
    assign(kind, "");
  });
}
function versionMessage(text, type = "") {
  $("variant-status").textContent = text;
  $("variant-status").className = "status " + type;
}
function makeNode(tag, className = "", text = "") {
  const node = document.createElement(tag);
  node.className = className;
  node.textContent = text;
  return node;
}
function renderVersionEditor() {
  const app = apps[selected];
  $("variant-section").hidden = !app;
  if (!app) return;
  $("variant-app-label").textContent = app.name + " (" + (formats.get(app.platform) || app.platform) + ")";
  const records = variantRecords(app);
  $("variant-admin-list").replaceChildren(...records.map((item, index) => {
    const record = item && typeof item === "object" ? item : {};
    const name = typeof record.name === "string" && record.name.trim() ? record.name : app.name;
    const row = makeNode("div", "variant-admin-row");
    const icon = makeNode("div", "icon", name[0].toUpperCase());
    icon.setAttribute("aria-hidden", "true");
    displayImage(icon, imageSource(record.logo) || app.logo, name[0].toUpperCase());
    const info = makeNode("div", "variant-admin-info");
    info.append(makeNode("strong", "", name));
    const meta = [record.developer, record.version].filter(v => typeof v === "string" && v.trim()).join(" · ");
    info.append(makeNode("small", "", meta || "No developer specified"));
    if (!downloadHref(app.platform, record)) info.append(makeNode("small", "", "Invalid download link"));
    const actions = makeNode("div", "variant-admin-actions");
    const edit = makeNode("button", "", "Edit");
    edit.type = "button";
    edit.onclick = () => openVersionForm(index);
    const remove = makeNode("button", "", "Remove");
    remove.type = "button";
    remove.disabled = records.length <= 1;
    remove.onclick = () => {
      if (variantEdit) { versionMessage("Save or cancel the open version before removing another.", "error"); return; }
      const updated = variantRecords(app).filter((_, i) => i !== index);
      if (!updated.length) return;
      app.variants = updated;
      dirtyPlatforms.add(app.platform);
      renderVersionEditor();
      versionMessage("Version removed. Export the platform JSON to publish.", "ok");
    };
    actions.append(edit, remove);
    row.append(icon, info, actions);
    return row;
  }));
}
function refreshVersionLogo() {
  const app = apps[selected];
  const name = $("variant-name").value.trim() || app?.name || "?";
  const typed = $("variant-logo-url").value.trim();
  const logo = typed ? imageSource(typed) : variantLogo;
  displayImage($("variant-preview"), logo || app?.logo, name[0].toUpperCase());
}
function openVersionForm(index) {
  if (variantEdit) { versionMessage("Save or cancel the open version first.", "error"); return; }
  const app = apps[selected];
  if (!app) return;
  const item = index === null ? {} : variantRecords(app)[index] || {};
  variantEdit = { app, index, record: typeof item === "object" ? item : {} };
  variantGeneration++;
  variantLogo = imageSource(item.logo) || "";
  $("variant-form-title").textContent = index === null ? "Add version" : "Edit version";
  $("variant-name").value = typeof item.name === "string" ? item.name : app.name;
  $("variant-developer").value = typeof item.developer === "string" ? item.developer : "";
  $("variant-number").value = typeof item.version === "string" ? item.version : "";
  $("variant-download").value = typeof item.downloadUrl === "string" ? item.downloadUrl : (typeof item.file === "string" ? item.file : "");
  $("variant-logo-url").value = variantLogo && !variantLogo.startsWith("data:") ? variantLogo : "";
  $("variant-file").value = "";
  $("variant-form").hidden = false;
  versionMessage("");
  refreshVersionLogo();
  $("variant-name").focus();
}
function closeVersionForm() {
  variantEdit = null;
  variantGeneration++;
  variantLogo = "";
  $("variant-form").hidden = true;
}
$("variant-add").onclick = () => openVersionForm(null);
$("variant-cancel").onclick = () => { closeVersionForm(); versionMessage(""); };
$("variant-name").addEventListener("input", refreshVersionLogo);
$("variant-logo-url").addEventListener("input", () => { variantGeneration++; refreshVersionLogo(); });
$("variant-remove-logo").onclick = () => { variantGeneration++; variantLogo = ""; $("variant-logo-url").value = ""; refreshVersionLogo(); };
$("variant-file").addEventListener("change", async event => {
  const file = event.target.files[0];
  if (!file || !variantEdit || variantPending) return;
  const generation = ++variantGeneration;
  variantPending = true;
  $("variant-save").disabled = true;
  busy(true);
  versionMessage("Preparing version logo…");
  try {
    const source = await rasterize(file, 512);
    if (variantEdit && generation === variantGeneration) {
      variantLogo = source;
      $("variant-logo-url").value = "";
      refreshVersionLogo();
      versionMessage("Logo ready.", "ok");
    }
  } catch (error) {
    if (generation === variantGeneration) versionMessage(error.message || "Could not read the logo.", "error");
  } finally {
    event.target.value = "";
    variantPending = false;
    $("variant-save").disabled = false;
    busy(false);
  }
});
$("variant-form").addEventListener("submit", event => {
  event.preventDefault();
  if (!variantEdit || variantPending) return;
  const app = apps[selected];
  if (app !== variantEdit.app) return;
  const name = $("variant-name").value.trim();
  const developer = $("variant-developer").value.trim();
  const version = $("variant-number").value.trim();
  const download = $("variant-download").value.trim();
  const typedLogo = $("variant-logo-url").value.trim();
  if (!name) { versionMessage("Enter a version name.", "error"); return; }
  const item = { ...variantEdit.record, name };
  delete item.file; delete item.downloadUrl; delete item.logo; delete item.developer; delete item.version;
  if (/^https:\/\//i.test(download)) item.downloadUrl = download;
  else item.file = download;
  if (!downloadHref(app.platform, item)) {
    versionMessage("Enter a valid HTTPS download link or a " + (formats.get(app.platform) || "package") + " file name.", "error"); return;
  }
  if (developer) item.developer = developer;
  if (version) item.version = version;
  if (typedLogo) {
    const source = imageSource(typedLogo);
    if (!source || (!source.startsWith("https:") && !source.startsWith("./"))) {
      versionMessage("Enter a valid HTTPS image URL or upload the logo.", "error"); return;
    }
    item.logo = source;
  } else if (variantLogo && !variantLogo.startsWith("https:") && !variantLogo.startsWith("./")) {
    item.logo = variantLogo;
  }
  const records = [...variantRecords(app)];
  if (variantEdit.index === null) records.push(item);
  else records[variantEdit.index] = item;
  app.variants = records;
  dirtyPlatforms.add(app.platform);
  closeVersionForm();
  renderVersionEditor();
  versionMessage("Version saved. Download the platform JSON to publish.", "ok");
});
$("app-select").addEventListener("change", () => {
  if (variantEdit) {
    $("app-select").value = String(selected);
    versionMessage("Save or cancel the open version before switching apps.", "error");
    return;
  }
  selected = Number($("app-select").value);
  versionMessage("");
  previewApp();
});
$("brand-size").addEventListener("input", () => {
  brand.size = Number($("brand-size").value);
  $("brand-size-value").textContent = brand.size + " px";
  $("brand-preview").style.setProperty("--logo-size", brand.size + "px");
  settingsDirty = true;
});
$("show-title").addEventListener("change", () => {
  brand.showTitle = $("show-title").checked;
  $("title-preview").hidden = !brand.showTitle;
  settingsDirty = true;
});
function downloadJson(name, data) {
  const blob = new Blob([JSON.stringify(data, null, 2) + "\n"], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  message(name + " downloaded. Upload it to GitHub to publish.", "ok");
}
for (const platform of ["android", "iphone"]) {
  $("save-apps-" + platform).addEventListener("click", () => {
    if (!ready || pending) return;
    if (variantEdit) {
      versionMessage("Save or cancel the open version first.", "error");
      message("Save or cancel the open version before exporting.", "error");
      return;
    }
    downloadJson(platformFiles[platform], apps.filter(app => app.platform === platform));
    dirtyPlatforms.delete(platform);
  });
}
$("save-settings").addEventListener("click", () => { if (!ready || pending) return; downloadJson("settings.json", { ...settings, branding: { ...settings.branding, ...brand } }); settingsDirty = false; });
window.addEventListener("beforeunload", event => {
  if (dirtyPlatforms.size || settingsDirty || pending || variantEdit) { event.preventDefault(); event.returnValue = ""; }
});
async function initialize() {
  try {
    try { if (localStorage.getItem("bra1d-ipa-theme") === "light") document.documentElement.dataset.theme = "light"; } catch {}
    [apps, settings] = await Promise.all([readAppsCatalog(), readCatalogFile("settings.json")]);
    if (!Array.isArray(apps) || !apps.every(app => app && typeof app.name === "string" && typeof app.platform === "string") ||
        !settings || typeof settings !== "object" || Array.isArray(settings)) throw new Error("Invalid app or settings JSON.");
    for (const [index, app] of apps.entries()) $("app-select").add(new Option(app.name + " (" + (app.platform === "iphone" ? "IPA" : "APK") + ")", String(index)));
    $("app-select").disabled = !apps.length;
    brand = readBranding(settings);
    previewApp();
    previewBrand();
    ready = true;
    $("editor-fields").disabled = false;
    $("load-status").hidden = true;
  } catch (error) {
    $("load-status").textContent = "Could not load existing configuration. Check android_apps.json, iphone_apps.json and settings.json on GitHub.";
    $("load-status").setAttribute("role", "alert");
  }
}
initialize();
