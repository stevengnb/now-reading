# Now Reading

A mobile app for reading documents one sentence at a time. Upload a PDF, DOCX, EPUB, or paste text — the app splits it into sentences and displays them one at a time in large, clean text. Navigate with Prev/Next buttons. Your position is saved automatically.

Built for anyone who wants to focus while reading dense text, or who reads aloud with a group.

## Features

- **One sentence at a time** — no walls of text, no losing your place
- **Multiple formats** — DOCX, PDF, EPUB, plain text, paste/type, or import from URL
- **Large, adjustable text** — font size, font family (Lora, Inter, Open Sans, OpenDyslexic), line spacing
- **Themes** — Light, Dark, Sepia, High Contrast
- **Annotations** — bookmarks, highlights, and notes per sentence
- **Text-to-speech** — listen with auto-advance
- **Reading stats** — daily goals, streaks, session time
- **Bilingual** — English and Indonesian UI
- **Fully offline** — no account, no server, all data stays on your device

## Install

Download the latest `.apk` from the [Releases](../../releases) page and install it on your Android device.

> On first install you may need to allow installation from unknown sources. Go to **Settings → Apps → Special app access → Install unknown apps**, then allow your browser or file manager.

iOS is not currently distributed. You can build it yourself from source.

## Build from Source

**Requirements:**
- Node.js 18+
- [Expo CLI](https://docs.expo.dev/get-started/installation/)
- [EAS CLI](https://docs.expo.dev/build/setup/) (for production builds)

**Run locally (Expo Go):**
```bash
cd app
npm install
npx expo start
```

Scan the QR code with the Expo Go app on your phone.

**Build APK for Android:**
```bash
npm install -g eas-cli
eas login
eas build --platform android --profile production
```

## Tech Stack

- [React Native](https://reactnative.dev/) + [Expo](https://expo.dev/) SDK 54
- [mammoth.js](https://github.com/mwilliamson/mammoth.js) — DOCX parsing
- [pdfjs-dist](https://github.com/mozilla/pdf.js) — PDF parsing
- [AsyncStorage](https://react-native-async-storage.github.io/async-storage/) — local storage
- [React Navigation](https://reactnavigation.org/) — screen navigation
- [expo-speech](https://docs.expo.dev/versions/latest/sdk/speech/) — text-to-speech

## License

MIT
