"use strict";
const $ = id => document.getElementById(id);
let apps = [], settings = {}, brand = readBranding({});
let selected = 0;
let ready = false;
let pending = 0;
let appsDirty = false, settingsDirty = false;
function message(text, type = "") {
  $("status").textContent = text;
  $("status").className = "status " + type;
}
function editFlag(kind) {
  if (kind === "app") appsDirty = true;
  else settingsDirty = true;
}
function previewApp() {
  const app = apps[selected];
  $("app-name").textContent = app?.name || "No apps";
  $("app-url").value = app?.logo && !app.logo.startsWith("data:") ? app.logo : "";
  displayImage($("app-preview"), app?.logo, (app?.name?.trim()[0] || "?").toUpperCase());
  $("app-image-fields").hidden = !app;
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
  editFlag(kind);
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
  $("save-apps").disabled = pending > 0;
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
$("app-select").addEventListener("change", () => { selected = Number($("app-select").value); previewApp(); });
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
$("save-apps").addEventListener("click", () => { if (!ready || pending) return; downloadJson("apps.json", apps); appsDirty = false; });
$("save-settings").addEventListener("click", () => { if (!ready || pending) return; downloadJson("settings.json", { ...settings, branding: { ...settings.branding, ...brand } }); settingsDirty = false; });
window.addEventListener("beforeunload", event => {
  if (appsDirty || settingsDirty || pending) { event.preventDefault(); event.returnValue = ""; }
});
async function initialize() {
  try {
    try { if (localStorage.getItem("bra1d-ipa-theme") === "light") document.documentElement.dataset.theme = "light"; } catch {}
    [apps, settings] = await Promise.all([readCatalogFile("apps.json"), readCatalogFile("settings.json")]);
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
    $("load-status").textContent = "Could not load existing configuration. Refresh or check apps.json and settings.json on GitHub.";
    $("load-status").setAttribute("role", "alert");
  }
}
initialize();
