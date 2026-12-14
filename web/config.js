// ─────────────────────────────────────────────────────────────
//  Menuli config — the only file you need to edit.
// ─────────────────────────────────────────────────────────────

// 1. Firebase web config (Firebase console → Project settings → Your apps)
export const firebaseConfig = {
  apiKey: "AIzaSyCvNovj61v7qb1RytHNSmwbsfmTojVlZQg",
  authDomain: "menuli-7775c.firebaseapp.com",
  projectId: "menuli-7775c",
  storageBucket: "menuli-7775c.firebasestorage.app",
  messagingSenderId: "428577204513",
  appId: "1:428577204513:web:5cbaef2016f9d479833660",
};

// 2. Cloudinary (free plan) for photos & videos
//    cloudName: shown on your Cloudinary dashboard
//    uploadPreset: Settings → Upload → Upload presets → add an UNSIGNED preset
export const cloudinary = {
  cloudName: "p3xzlbpn",
  uploadPreset: "menuli_unsigned",
};

// 3. The two of you. `email` is a hidden Firebase login (Authentication →
//    Users → Add user) — it never has to be a real inbox. Each of you types
//    that user's password on the entry screen.
export const people = {
  a: { name: "Kish", email: "a@menuli.chat", emoji: "🌸" },
  b: { name: "Menuli", email: "b@menuli.chat", emoji: "🌙" },
};

// What you type is used as the Firebase password as-is.
export const pinToPassword = (pin) => pin;

// Default theme for new devices (see THEMES in app.js)
export const defaultTheme = "midnight";
