import {
  collection,
  getDocs,
  limit,
  query,
  getFirestore,
  where,
} from 'firebase/firestore'
import { app } from '../firebase.js'

const db = getFirestore(app)

export async function searchUsers(searchTerm, currentUserId) {
  const normalizedTerm = searchTerm.trim().toLowerCase()
  if (!normalizedTerm) return []

  const profilesRef = collection(db, 'publicProfiles')
  const searchPrefix = (field) => getDocs(query(
    profilesRef,
    where('searchable', '==', true),
    where(field, '>=', normalizedTerm),
    where(field, '<=', `${normalizedTerm}\uf8ff`),
    limit(20)
  ))

  const [nameSnapshot, emailSnapshot] = await Promise.all([
    searchPrefix('nameLower'),
    searchPrefix('emailLower'),
  ])
  const usersById = new Map()

  for (const document of [...nameSnapshot.docs, ...emailSnapshot.docs]) {
    const user = document.data()
    if (user.uid !== currentUserId && user.searchable !== false) {
      usersById.set(user.uid, user)
    }
  }

  return [...usersById.values()]
}
