# ApplyMate — Smart Job Application Assistant

ApplyMate is a Chrome Extension (Manifest V3) built with React, Vite, and vanilla JavaScript that extracts form fields directly from webpage HTML/DOM structures to simplify job applications without OCR or any backend.

## Current Status: Phase 1 — Foundation

Phase 1 implements:
- React + Vite build setup producing a Manifest V3 extension in `dist/`.
- Extension popup UI (`popup.html` + `src/popup/App.jsx`) with an **Auto Fill** button.
- Working content script (`src/content/content.js`) bundled as a standalone IIFE (`dist/content.js`).
- Popup-to-content-script messaging (`EXTRACT_FIELDS`) with automatic fallback injection for tabs opened before loading/reloading the extension.
- Basic DOM form field extractor (`src/content/extractor.js`) collecting safe metadata (tag, type, ID, name, placeholder, associated label, ARIA attributes, autocomplete, required status, visibility, disabled state, and select option counts — never reading or logging field values).
- Minimal background service worker (`src/background/service-worker.js`).
- Placeholder modules for Phase 2 (`src/storage/profile.js`), Phase 4 (`src/content/field-classifier.js`), and Phase 5 (`src/content/autofill.js`).

> **Note:** Phase 1 intentionally only inspects and reports form field metadata. Profile storage, classification, and autofill will be added incrementally in Phases 2–5. ApplyMate never auto-submits applications.

## Project Structure

```text
ApplyMate/
├── popup.html
├── public/
│   ├── manifest.json
│   └── icons/
├── src/
│   ├── popup/
│   │   ├── main.jsx
│   │   ├── App.jsx
│   │   └── components/
│   │       ├── Header.jsx
│   │       └── FieldList.jsx
│   ├── background/
│   │   └── service-worker.js
│   ├── content/
│   │   ├── content.js
│   │   ├── extractor.js
│   │   ├── field-classifier.js   (placeholder — Phase 4)
│   │   └── autofill.js           (placeholder — Phase 5)
│   ├── storage/
│   │   └── profile.js            (placeholder — Phase 2)
│   └── styles/
│       └── style.css
├── test-pages/
│   └── sample-application.html
├── vite.config.js
├── vite.content.config.js
└── package.json
```

## Build

```bash
npm install
npm run build
```

This builds the popup UI, background service worker, manifest, icons, and standalone content script into `dist/`.

## Load in Chrome (Developer Mode)

1. Open `chrome://extensions` in Google Chrome.
2. Enable **Developer mode** (top-right toggle).
3. Click **Load unpacked**.
4. Select the `dist/` folder inside this project.
5. *(Optional for local HTML testing)* Open ApplyMate's **Details** and enable **Allow access to file URLs**, then open `test-pages/sample-application.html` in Chrome.
6. Click the **ApplyMate** toolbar icon and click **Auto Fill** to inspect detected form fields.

## Permissions

Phase 1 requests only the minimum required permissions:
- `activeTab` — access the currently active tab when the user invokes the popup.
- `scripting` — inject `content.js` on demand if a tab was already open before installing/reloading the extension.

## Roadmap

- [x] **Phase 1 — Foundation** (React + Vite, MV3 manifest, popup, content script, messaging, basic DOM extraction)
- [ ] **Phase 2 — Profile Management** (`chrome.storage.local` + profile editor UI)
- [ ] **Phase 3 — Form Extraction** (expanded label/ARIA/required heuristics and testing)
- [ ] **Phase 4 — Field Classification** (rule-based field classifier and profile mapping)
- [ ] **Phase 5 — Autofill** (populate inputs/textareas/selects, events, highlights, review UI)
- [ ] **Phase 6 — Testing & Compatibility** (live sites, dynamic forms, iframes/shadow DOM)
