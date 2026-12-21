"use strict";

// Only image URLs are accepted. Embedded uploads are rasterized by the editor.
function imageSource(value) {
  if (typeof value !== "string" || !value.trim() || value.length > 2000000) return null;
  const src = value.trim();
  if (/^data:image\/(?:png|jpeg|webp|x-icon|vnd\.microsoft\.icon);base64,[A-Za-z0-9+/]+={0,2}$/i.test(src)) return src;
  if (/^\.\/(?:[A-Za-z0-9_% .-]+\/)*[A-Za-z0-9_% .-]+\.(?:png|jpe?g|webp|svg|ico)$/i.test(src) &&
      !src.split("/").some(part => part === "..") && !/%(?:2e|2f|5c)/i.test(src)) return src;
  try {
    const url = new URL(src);
    if (url.protocol === "https:" && !url.username && !url.password) return url.href;
  } catch {}
  return null;
}

const imageGenerations = new WeakMap();
function displayImage(container, value, fallback) {
  const generation = (imageGenerations.get(container) || 0) + 1;
  imageGenerations.set(container, generation);
  container.replaceChildren(document.createTextNode(fallback));
  container.classList.remove("has-image");
  const src = imageSource(value);
  if (!src) return;
  const image = new Image();
  image.alt = "";
  image.referrerPolicy = "no-referrer";
  image.addEventListener("load", () => {
    if (imageGenerations.get(container) !== generation) return;
    container.replaceChildren(image);
    container.classList.add("has-image");
  }, { once: true });
  image.src = src;
}

function readBranding(settings) {
  const b = settings?.branding && typeof settings.branding === "object" ? settings.branding : {};
  return {
    logo: imageSource(b.logo) || "",
    favicon: imageSource(b.favicon) || "",
    size: Number.isFinite(b.size) ? Math.min(36, Math.max(20, b.size)) : 30,
    showTitle: b.showTitle !== false,
    revision: typeof b.revision === "number" && Number.isFinite(b.revision) ? b.revision : 0
  };
}

function applyBranding(settings) {
  const b = readBranding(settings);
  const logo = document.getElementById("brand-logo");
  if (logo) {
    displayImage(logo, b.logo, "B");
    logo.style.setProperty("--logo-size", b.size + "px");
    document.getElementById("brand-title").hidden = !b.showTitle;
  }
  let favicon = document.getElementById("brand-favicon");
  if (!b.favicon) {
    favicon?.remove();
    return;
  }
  if (!favicon) {
    favicon = document.createElement("link");
    favicon.id = "brand-favicon";
    favicon.rel = "icon";
    document.head.append(favicon);
  }
  if (b.favicon.startsWith("data:")) {
    favicon.href = b.favicon;
  } else {
    const url = new URL(b.favicon, document.baseURI);
    if (b.revision && url.origin === location.origin) url.searchParams.set("bra1d_icon", String(b.revision));
    favicon.href = url.href;
  }
}

// Current deployment uses the repository root; legacy json/ is supported.
async function readCatalogFile(file, optional = false) {
  let response = await fetch("./" + file, { cache: "no-cache" });
  if (response.status === 404) response = await fetch("./json/" + file, { cache: "no-cache" });
  if (optional && response.status === 404) return null;
  if (!response.ok) throw new Error("Could not load " + file);
  const data = await response.json();
  if (optional && data === null) throw new Error("Invalid " + file);
  return data;
}

const platformFiles = { android: "android_apps.json", iphone: "iphone_apps.json" };
function platformEntries(items, platform) {
  if (!Array.isArray(items) || !items.every(app => app && typeof app === "object" &&
    !Array.isArray(app) && (app.platform === undefined || app.platform === platform))) {
    throw new Error("Invalid " + platformFiles[platform]);
  }
  return items.map(app => ({ ...app, platform }));
}

async function readAppsCatalog() {
  const [android, iphone] = await Promise.all([
    readCatalogFile(platformFiles.android, true),
    readCatalogFile(platformFiles.iphone, true)
  ]);
  if (android === null && iphone === null) {
    // Migrate old projects before the two new files have been uploaded.
    const legacy = await readCatalogFile("apps.json");
    if (!Array.isArray(legacy) || !legacy.every(app => app && typeof app === "object" &&
      (app.platform === "android" || app.platform === "iphone"))) throw new Error("Invalid legacy apps.json");
    return legacy;
  }
  if (android === null || iphone === null) {
    throw new Error("Both android_apps.json and iphone_apps.json must be uploaded together.");
  }
  return [...platformEntries(android, "android"), ...platformEntries(iphone, "iphone")];
}
