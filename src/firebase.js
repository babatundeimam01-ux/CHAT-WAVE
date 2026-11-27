import { initializeApp } from "firebase/app";
import { getAuth } from "firebase/auth";
import { getStorage } from "firebase/storage";

// Paste your actual Firebase configuration here
const firebaseConfig = {
  apiKey: "AIzaSyAXysNBqLR9157OUcPupVs18Zrb12CIZdc",
  authDomain: "chatwave-49337.firebaseapp.com",
  projectId: "chatwave-49337",
  storageBucket: "chatwave-49337.firebasestorage.app",
  messagingSenderId: "889941013855",
  appId: "1:889941013855:web:85d6aa63dd70dd9bc7f2ea",
  measurementId: "G-D5HG931TH7"
};

const app = initializeApp(firebaseConfig);

export { app };
export const auth = getAuth(app);
export const storage = getStorage(app);