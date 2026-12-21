"use strict";
const formats = new Map([["iphone", "IPA"], ["android", "APK"]]);

function downloadHref(platform, item) {
  const format = formats.get(platform);
  if (!format || !item || typeof item !== "object") return null;
  if (item.downloadUrl !== undefined) {
    try {
      const url = new URL(item.downloadUrl);
      if (url.protocol === "https:" && !url.username && !url.password) return url.href;
    } catch {}
    return null;
  }
  if (typeof item.file === "string" && /^[a-z0-9][a-z0-9._ -]*$/i.test(item.file) &&
      item.file.toUpperCase().endsWith("." + format)) {
    return "./apps/" + platform + "/" + encodeURIComponent(item.file);
  }
  return null;
}

function legacyVariant(app) {
  const result = { name: app.name };
  for (const key of ["developer", "version", "file", "downloadUrl"]) {
    if (app[key] !== undefined) result[key] = app[key];
  }
  return result;
}

// Existing apps.json entries work unchanged. Once variants are configured,
// each option is independent and can have its own developer, logo and file.
function variantRecords(app) {
  return Array.isArray(app?.variants) && app.variants.length
    ? app.variants : [legacyVariant(app)];
}
function downloadOptions(app) {
  if (!app || !formats.has(app.platform)) return [];
  const normalize = item => {
    const href = downloadHref(app.platform, item);
    if (!href) return null;
    const label = typeof item.name === "string" && item.name.trim() ? item.name.trim() : app.name;
    return {
      name: label,
      developer: typeof item.developer === "string" ? item.developer : "",
      version: typeof item.version === "string" ? item.version : "",
      logo: imageSource(item.logo) || imageSource(app.logo) || "",
      href,
      file: item.downloadUrl === undefined ? item.file : null
    };
  };
  const choices = variantRecords(app).map(normalize).filter(Boolean);
  if (choices.length) return choices;
  const fallback = normalize(legacyVariant(app));
  return fallback ? [fallback] : [];
}
