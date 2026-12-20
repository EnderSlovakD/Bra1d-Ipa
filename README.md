# Bra1d Ipa

[Open the app library](https://enderslovakd.github.io/Bra1d-Ipa/).

## Owner updates

Sign in to GitHub as EnderSlovakD. Keep this personal repository's write access restricted to the owner. Review collaborators, installed apps and write-enabled deploy keys in repository settings. Everyone with write access can change the published site.

- **Add** an IPA to `apps/iphone/` or an APK to `apps/android/`. Add an entry to `json/apps.json` using the exact filename, including capitalization. Use letters, numbers, spaces, dots, underscores or hyphens, starting with a letter or digit.
- **Edit** the name or description in the catalog. For a replacement download, upload the new file and update the entry.
- **Delete** the entry and its package file. Keep the catalog as an empty array when removing the final app.

Commit the package and catalog together when using Git. In GitHub's web editor, upload a new package before listing it, and remove a listing before deleting its package. Publish changes on `main`.

Example catalog entry (the package must exist before publishing):

```json
[
  {
    "platform": "iphone",
    "name": "Field Notes",
    "description": "A pocket notebook for field observations.",
    "file": "Field-Notes.ipa"
  }
]
```

Android entries use platform `android` and an `.apk` file. Configure the page sizes and default in `json/settings.json`. GitHub Pages serves the root of `main`. After a push, check the Pages deployment in Actions and open the library URL above.
