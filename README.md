# JW Backup App

Merge multiple JW Library backup files (`.jwbackup`) into a single combined backup — entirely in your browser.

## Privacy

**Your data never leaves your device.** All processing happens client-side:

- Backup files are read and processed in-memory using SQLite (via sql.js/wasm).
- No data is uploaded to any server.
- No cookies, no tracking, no analytics.
- The merged result is downloaded directly to your device.

## How to Use

### 1. Upload
Drag and drop (or select) `.jwbackup` files from your devices. Each file represents a backup of one device's JW Library data.

### 2. Order (Priority)
Arrange the devices in priority order. When conflicts are found, the highest-priority device's version is preferred by default.

### 3. Merge
The app merges all backups into one — combining notes, highlights, and bookmarks.

### 4. Resolve Conflicts
Review any items that have conflicting edits across devices and choose which version to keep.

### 5. Export
Download your merged backup file to restore on your device.

## Run Locally

```bash
# Install dependencies
npm install

# Start the dev server
npm start
```

Open `http://localhost:4200` in your browser.

## Build

```bash
# Development build
npm run build

# Production build (output in dist/jwbackupapp)
npm run build:prod
```

### Deploy to GitHub Pages

The project includes a GitHub Actions workflow (`.github/workflows/deploy.yml`) that automatically builds and deploys to the `gh-pages` branch whenever changes are pushed to `main`.

To enable:

1. Push to a GitHub repository.
2. Go to **Settings > Pages** and set the source to **GitHub Actions**.
3. The workflow runs automatically on push to `main`.

Once deployed, the app is available at `https://<your-username>.github.io/jwbackupapp/`.

## Tech Stack

- **Angular 21** — standalone components, signals, control flow
- **sql.js** (SQLite via WebAssembly) — offline data processing
- **fflate** — ZIP compression for `.jwbackup` files
- **GitHub Actions** — CI/CD to GitHub Pages

## License

MIT
