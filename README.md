# 💖 HeartSyncApp

**HeartSyncApp** is a real-time, interactive mobile application designed for couples or close partners to connect, chat, and share drawings. Built with **React Native (Expo)**, **Shopify React Native Skia** for drawing, and **Firebase** for backend communication, it offers a seamless and engaging space for two people to synchronize their hearts and thoughts.

---

## 🚀 Features

- **🔗 Real-Time Pairing:** Send and receive connection requests to sync with your partner.
- **💬 Real-Time Chat:** Message each other instantly with Firestore-backed real-time messaging.
- **🎨 Interactive Drawing Canvas:** Sketch, doodle, and draw using a smooth canvas built with **React Native Skia** and **React Native Reanimated**.
- **📥 Drawing Inbox & Viewer:** Save, send, and view shared drawings directly from your shared inbox.
- **⚡ Responsive Layouts:** Optimized for iOS, Android, and web.

---

## 🛠️ Technology Stack

- **Framework:** [Expo](https://expo.dev) / [React Native](https://reactnative.dev)
- **Database & Backend:** [Firebase Firestore & Authentication](https://firebase.google.com/)
- **Graphics & Drawing Canvas:** [@shopify/react-native-skia](https://shopify.github.io/react-native-skia/)
- **Animations:** [React Native Reanimated](https://docs.swmansion.com/react-native-reanimated/)
- **Navigation:** [Expo Router](https://docs.expo.dev/router/introduction/) (File-based routing)

---

## 📋 Prerequisites

Before running the application, make sure you have:
- [Node.js](https://nodejs.org) (v18 or higher recommended)
- [Expo Go](https://expo.dev/go) app installed on your physical device, or an iOS/Android emulator configured.
- A Firebase project set up with Firestore, Firebase Storage, and Authentication enabled.

---

## ⚙️ Setup and Installation

1. **Clone the repository:**
   ```bash
   git clone https://github.com/Abood-arc/HeartSyncApp.git
   cd HeartSyncApp
   ```

2. **Install dependencies:**
   ```bash
   npm install
   ```

3. **Configure Firebase:**
   - Add your client configuration files (e.g., `google-services.json` and `GoogleService-Info.plist`) or update the Firebase initialization settings inside the app.
   - Run the development server with standard configuration.

4. **Start the development server:**
   ```bash
   npm run start
   ```
   Press `a` for Android emulator, `i` for iOS simulator, or scan the QR code with your Expo Go app.

---

## 📂 Project Structure

```text
HeartSyncApp/
├── app/                  # Expo Router file-based navigation (tabs & modals)
├── src/                  # Application source code
│   ├── components/       # Custom UI components
│   ├── navigation/       # Navigation configurations
│   ├── screens/          # Core screens (Chat, Connect, Draw, etc.)
│   └── services/         # Firebase integration & business logic
├── functions/            # Firebase Cloud Functions codebase
├── assets/               # Local static images, fonts, and assets
└── package.json          # Dependency definition file
```

---

## 📄 License

This project is private and proprietary. All rights reserved.
