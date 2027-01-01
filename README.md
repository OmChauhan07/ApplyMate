# ApplyMate — Smart Job Application Assistant

ApplyMate is a Chrome Extension (Manifest V3) built with React, Vite, and vanilla JavaScript that extracts HTML form fields directly from job application webpages (including open Shadow DOM and same-origin iframes), classifies them using multi-signal rules, and fills them using your locally saved profile or parsed resume — with zero OCR and zero backend.

## Features

- **Form Scanner & Autofill Engine**
  - **Inspect** mode extracts and classifies fields with confidence badges and mapped profile categories before changing the page.
  - **Auto Fill** populates `<input>`, `<textarea>`, and `<select>` controls (including React/Vue controlled inputs via native prototype setters + bubbling `input`/`change`/`blur` events).
  - **Overwrite protection:** Existing user-entered values are never overwritten unless you explicitly check **Overwrite existing field values**.
  - **Review highlights:** Outlines filled fields (green), missing required fields (red), and skipped-existing or manual fields like resume uploads (amber), with a one-click **Clear Highlights** button.
  - **Compatibility:** Supports dynamic form updates (`MutationObserver`), open Shadow DOM controls, and accessible same-origin iframes (cross-origin iframes are safely reported without attempting to bypass browser security).
  - **Never auto-submits** job applications.
- **Profile Manager (`chrome.storage.local`)**
  - Stores Personal Info, Education (multiple entries), Technical Skills (11 semantic categories), Work Experience (multiple entries), Projects, and Certifications locally.
  - Seamless migration preserves legacy saved records automatically.
- **Resume Extractor (5-stage local pipeline)**
  - Processes text-based `.pdf` (PDF.js with locally bundled worker) and `.docx` (Mammoth.js) files 100% locally.
  - Quick upload bar right at the top of the popup (click or drag-and-drop).
  - Independent stages: **Document Parsing → Section Detection → Information Extraction → Normalization → Validation** (reporting confirmed vs. to-verify fields).
  - Conflict resolution shows saved vs. extracted values side-by-side and leaves conflicting fields unchecked by default so existing profile data is never overwritten silently.
- **Dark Mode & Centered Preview**
  - Light/Dark theme toggle persisted in `chrome.storage.local` (and `localStorage` during localhost preview).
  - Compact edge-to-edge popup in Chrome (`460px`), centered card when previewed in a wide browser tab.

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
│   │       ├── FieldList.jsx
│   │       ├── ProfileForm.jsx
│   │       └── ResumeExtractor.jsx
│   ├── background/
│   │   └── service-worker.js
│   ├── content/
│   │   ├── content.js
│   │   ├── extractor.js          (DOM, Shadow DOM & same-origin iframe extraction)
│   │   ├── field-classifier.js   (weighted multi-signal classifier & profile mapper)
│   │   └── autofill.js           (native-setter autofill, events & highlights)
│   ├── extractor/
│   │   ├── pdf-parser.js         (Stage 1: local PDF.js parser)
│   │   ├── docx-parser.js        (Stage 1: local Mammoth.js parser)
│   │   ├── section-detector.js   (Stage 2: section segmentation)
│   │   ├── skill-dictionary.js   (semantic 11-category skill classifier)
│   │   ├── information-extractor.js (Stage 3: structured extraction)
│   │   ├── normalizer.js         (Stage 4: cleanup & deduplication)
│   │   ├── validator.js          (Stage 5: confirmed vs. uncertain validation)
│   │   └── resume-parser.js      (5-stage orchestrator)
│   ├── storage/
│   │   └── profile.js            (chrome.storage.local schema, migration & merge)
│   └── styles/
│       ├── style.css
│       └── extractor.css
├── test-pages/
│   ├── sample-application.html
│   └── dynamic-and-shadow-form.html
├── test-resumes/
│   ├── sample-resume.pdf
│   ├── sample-resume.docx
│   └── empty-scanned-sample.pdf
├── vite.config.js
├── vite.content.config.js
└── package.json
```

## Build

```bash
npm install
npm run build
```

This builds the popup UI, local PDF.js worker, background service worker, manifest, icons, and standalone content script (`dist/content.js` IIFE) into `dist/`.

## Load in Chrome (Developer Mode)

1. Open `chrome://extensions` in Google Chrome.
2. Enable **Developer mode** (top-right toggle).
3. Click **Load unpacked**.
4. Select the `dist/` folder inside this project.
5. *(Optional for local `file://` testing)* Open ApplyMate's **Details** and enable **Allow access to file URLs**, then open `test-pages/sample-application.html` or `test-pages/dynamic-and-shadow-form.html`.
6. Click the **ApplyMate** toolbar icon to upload a resume, edit your **Profile**, **Inspect** fields, or **Auto Fill** and review highlighted fields before submitting manually.

## Permissions

ApplyMate requests only the minimum required permissions:
- `activeTab` — access the currently active tab when invoked by the user.
- `scripting` — inject `content.js` on demand if a tab was already open before installing/reloading the extension.
- `storage` — persist your profile and theme preference locally with `chrome.storage.local`.

## Roadmap

- [x] **Phase 1 — Foundation** (React + Vite, MV3 manifest, popup, content script, messaging, basic DOM extraction)
- [x] **Phase 2 — Profile Management** (`chrome.storage.local`, Profile Manager UI, Resume Extractor, conflict-safe merging)
- [x] **Phase 3 — Form Extraction** (expanded label/ARIA/sibling/fieldset/required heuristics, clean wrapped `<select>` labels, Shadow DOM & same-origin iframe traversal)
- [x] **Phase 4 — Field Classification** (weighted multi-signal classifier, profile mapping, degree alias matching for `<select>` dropdowns)
- [x] **Phase 5 — Autofill** (native setters for text/textarea/select, `input`/`change`/`blur` events, overwrite protection, removable highlights, review summary, never auto-submits)
- [x] **Phase 6 — Testing & Compatibility** (dynamic form `MutationObserver`, Shadow DOM & iframe test page, automated extraction/classification/autofill tests)
