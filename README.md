# Disk Pulse

Disk Pulse is a cross-platform desktop storage analyzer built with Electron. It scans a selected folder, shows file and folder counts, visualizes usage by file type, identifies the largest files, and lets you browse or open items safely.

## Features

- Choose and scan any folder
- Browse folders with navigation history
- Search files in the current folder and across largest files
- View storage totals by file extension
- Open files or reveal them in the system file manager
- Move selected files or folders to the system trash
- Cross-platform desktop packaging for Windows, macOS, and Linux

## Run from source

Requirements: Node.js 18 or newer.

```bash
npm install
npm start
```

## Build a desktop app

```bash
npm run dist
```

Linux AppImage build:

```bash
npm run dist:linux
```

Portable Linux build:

```bash
npm run dist:linux-portable
```

Windows package build:

```bash
npm run dist:windows
```

macOS package build:

```bash
npm run dist:mac
```

Build output is written to the `dist` directory.

## Safety

Disk Pulse does not permanently delete files. The trash action uses the operating system's native trash/recycle bin API.
