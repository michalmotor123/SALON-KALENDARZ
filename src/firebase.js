import { initializeApp } from 'firebase/app'
import { getAuth } from 'firebase/auth'
import { getFirestore } from 'firebase/firestore'

const firebaseConfig = {
  apiKey: 'AIzaSyAvkaKwsUN7EJew_OlzbmZszNKFTqStGFY',
  authDomain: 'salon-rezerwacje-672f4.firebaseapp.com',
  projectId: 'salon-rezerwacje-672f4',
  storageBucket: 'salon-rezerwacje-672f4.firebasestorage.app',
  messagingSenderId: '393649655518',
  appId: '1:393649655518:web:9e226a4ba1f7c0c282bc4f',
}

const app = initializeApp(firebaseConfig)
export const auth = getAuth(app)
export const db = getFirestore(app)
