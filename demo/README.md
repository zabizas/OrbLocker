# OrbLocker browser extension (demo)

This folder contains a **Chrome Manifest V3** extension: risk-aware transaction handling, **SignScope** review UI on dapps, and a **Pay with Orblocker** flow that opens a **SignScope demo** window.

Repository: [github.com/zabizas/OrbLocker](https://github.com/zabizas/OrbLocker)

## Build

From `demo/orbelocker-extension`:

```bash
npm install
npm run build
npm run build:icons
```

## Load in Chrome

1. Open `chrome://extensions`
2. Enable **Developer mode**
3. **Load unpacked** → select `demo/orbelocker-extension` (this folder after build)

## Notes

- `node_modules/` and `dist/` are gitignored; run `npm install` and `npm run build` locally.
- The extension does not custody keys; it wraps `window.ethereum` in the page to score and optionally block or review transactions.
