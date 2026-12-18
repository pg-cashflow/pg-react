import { initializeApp, getApps } from "firebase/app";
import { browserSessionPersistence, getAuth, setPersistence } from "firebase/auth";
import { initializeAppCheck, getToken, ReCaptchaEnterpriseProvider, type AppCheck } from "firebase/app-check";

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
};

function assertFirebaseConfig(): void {
  const required = [
    ["VITE_FIREBASE_API_KEY", firebaseConfig.apiKey],
    ["VITE_FIREBASE_AUTH_DOMAIN", firebaseConfig.authDomain],
    ["VITE_FIREBASE_PROJECT_ID", firebaseConfig.projectId],
    ["VITE_FIREBASE_APP_ID", firebaseConfig.appId],
  ] as const;
  const absent = required.filter(([, v]) => !v).map(([k]) => k);
  if (absent.length > 0) {
    throw new Error(
      `Missing Firebase env: ${absent.join(", ")}. Copy .env.example to .env.local and fill values from Firebase Console.`
    );
  }
}

assertFirebaseConfig();

export const firebaseApp = getApps().length ? getApps()[0]! : initializeApp(firebaseConfig);
export const firebaseAuth = getAuth(firebaseApp);

if (typeof window !== "undefined") {
  void setPersistence(firebaseAuth, browserSessionPersistence).catch(() => {});
}

// Initialize Firebase App Check (fail-closed in production/staging builds)
const appCheckKey = import.meta.env.VITE_FIREBASE_APPCHECK_KEY;
let appCheckInstance: AppCheck | null = null;
if (typeof window !== "undefined") {
  if (appCheckKey) {
    try {
      appCheckInstance = initializeAppCheck(firebaseApp, {
        provider: new ReCaptchaEnterpriseProvider(appCheckKey),
        isTokenAutoRefreshEnabled: true,
      });
    } catch (err) {
      if (import.meta.env.PROD) {
        throw err instanceof Error ? err : new Error("Firebase App Check initialization failed");
      }
      console.warn("Firebase App Check initialization error:", err);
    }
  } else if (import.meta.env.PROD) {
    throw new Error("Missing VITE_FIREBASE_APPCHECK_KEY in production/staging build");
  }
}

export async function getAppCheckToken(): Promise<string | null> {
  if (typeof window === "undefined") return null;
  if (!appCheckInstance) {
    if (import.meta.env.PROD) {
      throw new Error("Firebase App Check is not initialized");
    }
    return null;
  }
  const result = await getToken(appCheckInstance, false);
  if (!result?.token) {
    throw new Error("Failed to obtain Firebase App Check token");
  }
  return result.token;
}

