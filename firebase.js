import { initializeApp } from "firebase/app";
import { getAuth, signInAnonymously } from "firebase/auth";
import { getDatabase } from "firebase/database";

// Firebase web app configuration supplied by the project owner.
// Add the Realtime Database URL from Firebase Console before running.
const firebaseConfig = {
  apiKey: "AIzaSyDneSbFAbzrN4bwocsSJ_NL-gAX9H7xI0k",
  authDomain: "name-rotation-wheel.firebaseapp.com",
  databaseURL: "https://name-rotation-wheel-default-rtdb.firebaseio.com",
  projectId: "name-rotation-wheel",
  storageBucket: "name-rotation-wheel.firebasestorage.app",
  messagingSenderId: "1078443889708",
  appId: "1:1078443889708:web:8e11d1ed9f28e94f036d89"
};

const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getDatabase(app);

export async function signInGuest() {
  if (!auth.currentUser) {
    await signInAnonymously(auth);
  }
}
