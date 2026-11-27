import {
  collection,
  deleteDoc,
  doc,
  FieldPath,
  getFirestore,
  limit,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  where,
  writeBatch,
} from 'firebase/firestore'
import { app } from '../firebase.js'

const db = getFirestore(app)
const allowedReactions = ['👍', '❤️', '😂', '😮', '😢', '🙏']

function getConversationId(firstUserId, secondUserId) {
  return [firstUserId, secondUserId].sort().join('__')
}

function formatTime(timestamp) {
  if (!timestamp?.toDate) return ''
  return new Intl.DateTimeFormat('en', {
    hour: 'numeric',
    minute: '2-digit',
  }).format(timestamp.toDate())
}

function getInitials(name = '') {
  return name.trim().split(/\s+/).slice(0, 2).map((part) => part[0]).join('').toUpperCase() || '?'
}

function getMemberNames(user, profile) {
  return {
    [user.uid]: profile?.name || user.displayName || user.email || 'ChatWave member',
  }
}

export function watchConversations(userId, onUpdate, onError) {
  const conversationsQuery = query(
    collection(db, 'conversations'),
    where('participants', 'array-contains', userId)
  )

  const deliveredLatestMessages = new Set()
  return onSnapshot(conversationsQuery, (snapshot) => {
    for (const conversationDocument of snapshot.docs) {
      const conversation = conversationDocument.data()
      const messageId = conversation.lastMessageId
      if (
        messageId
        && conversation.lastMessageSenderId
        && conversation.lastMessageSenderId !== userId
      ) {
        const deliveryKey = `${conversationDocument.id}:${messageId}`
        if (!deliveredLatestMessages.has(deliveryKey)) {
          deliveredLatestMessages.add(deliveryKey)
          void markMessageDelivered(conversationDocument.id, messageId, userId).catch((error) => {
            deliveredLatestMessages.delete(deliveryKey)
            onError(error)
          })
        }
      }
    }

    const conversations = snapshot.docs.map((conversationDocument) => {
      const conversation = conversationDocument.data()
      const members = conversation.participants.map((uid) => ({
        uid,
        name: conversation.memberNames?.[uid] || 'ChatWave member',
        email: conversation.memberEmails?.[uid] || '',
        photoURL: conversation.memberPhotos?.[uid] || '',
      }))
      const isGroup = conversation.type === 'group'
      const otherMember = members.find((member) => member.uid !== userId)
      const name = isGroup
        ? conversation.title || 'Group chat'
        : otherMember?.name || 'ChatWave member'
      const colorOptions = ['peach', 'lavender', 'rose', 'mint', 'blue', 'yellow']
      const colorIndex = [...conversationDocument.id].reduce((sum, character) => sum + character.charCodeAt(0), 0) % colorOptions.length

      return {
        id: conversationDocument.id,
        isGroup,
        title: conversation.title || '',
        createdBy: conversation.createdBy || '',
        participants: conversation.participants,
        members,
        otherUserId: otherMember?.uid || '',
        name,
        initials: getInitials(name),
        photoURL: isGroup ? '' : otherMember?.photoURL || '',
        color: colorOptions[colorIndex],
        status: isGroup ? `${members.length} members` : 'ChatWave member',
        time: formatTime(conversation.lastMessageAt),
        lastMessage: conversation.lastMessage || 'Start a conversation',
        updatedAt: conversation.updatedAt?.toMillis?.() || 0,
      }
    })

    conversations.sort((first, second) => second.updatedAt - first.updatedAt)
    onUpdate(conversations)
  }, onError)
}

export function watchMessages(conversationId, onUpdate, onError) {
  const messagesQuery = query(
    collection(db, 'conversations', conversationId, 'messages'),
    orderBy('createdAt', 'desc'),
    limit(200)
  )

  return onSnapshot(messagesQuery, { includeMetadataChanges: true }, (snapshot) => {
    const messages = snapshot.docs.map((messageDocument) => {
      const message = messageDocument.data()
      return {
        id: messageDocument.id,
        from: message.senderId,
        pending: messageDocument.metadata.hasPendingWrites,
        senderName: message.senderName || 'ChatWave member',
        text: message.text,
        time: formatTime(message.createdAt),
        reactions: message.reactions || {},
        deliveredBy: message.deliveredBy || {},
        readBy: message.readBy || {},
        replyTo: message.replyTo || null,
        edited: Boolean(message.editedAt),
        deleted: Boolean(message.deleted),
      }
    })
    onUpdate(messages.reverse())
  }, onError)
}

export function watchTyping(conversationId, currentUserId, onUpdate, onError) {
  let typingUsers = []
  const publishActiveTypers = () => {
    const cutoff = Date.now() - 8000
    onUpdate(typingUsers.filter((entry) => (
      entry.uid !== currentUserId
      && entry.updatedAt?.toDate?.().getTime() > cutoff
    )).map((entry) => entry.uid))
  }
  const unsubscribe = onSnapshot(
    collection(db, 'conversations', conversationId, 'typing'),
    (snapshot) => {
      typingUsers = snapshot.docs.map((typingDocument) => typingDocument.data())
      publishActiveTypers()
    },
    onError
  )
  const expirationTimer = setInterval(publishActiveTypers, 3000)

  return () => {
    clearInterval(expirationTimer)
    unsubscribe()
  }
}

export async function startConversation(currentUser, currentProfile, person) {
  const conversationId = getConversationId(currentUser.uid, person.uid)
  const conversationRef = doc(db, 'conversations', conversationId)
  const participants = [currentUser.uid, person.uid].sort()
  const memberNames = {
    ...getMemberNames(currentUser, currentProfile),
    [person.uid]: person.name,
  }
  const memberEmails = {
    [currentUser.uid]: currentProfile?.email || currentUser.email || '',
    [person.uid]: person.email || '',
  }
  const memberPhotos = {
    [currentUser.uid]: currentProfile?.photoURL || '',
    [person.uid]: person.photoURL || '',
  }

  await runTransaction(db, async (transaction) => {
    const conversationSnapshot = await transaction.get(conversationRef)
    const update = {
      memberNames,
      memberEmails,
      memberPhotos,
      updatedAt: serverTimestamp(),
    }

    if (conversationSnapshot.exists()) {
      transaction.update(conversationRef, {
        ...update,
        type: conversationSnapshot.data().type || 'direct',
      })
    } else {
      transaction.set(conversationRef, {
        ...update,
        type: 'direct',
        participants,
        lastMessage: '',
        lastMessageId: null,
        lastMessageSenderId: null,
        lastMessageAt: null,
        createdAt: serverTimestamp(),
      })
    }
  })

  return conversationId
}

export async function createGroupConversation(currentUser, currentProfile, people, title) {
  if (people.length < 2) throw new Error('Choose at least two people for a group.')
  const groupTitle = title.trim()
  if (!groupTitle) throw new Error('Enter a group name.')

  const peopleById = new Map(people.map((person) => [person.uid, person]))
  const participants = [currentUser.uid, ...peopleById.keys()].sort()
  const memberNames = getMemberNames(currentUser, currentProfile)
  const memberEmails = { [currentUser.uid]: currentProfile?.email || currentUser.email || '' }
  const memberPhotos = { [currentUser.uid]: currentProfile?.photoURL || '' }

  for (const person of peopleById.values()) {
    memberNames[person.uid] = person.name
    memberEmails[person.uid] = person.email || ''
    memberPhotos[person.uid] = person.photoURL || ''
  }

  const conversationRef = doc(collection(db, 'conversations'))
  await setDoc(conversationRef, {
    type: 'group',
    title: groupTitle,
    createdBy: currentUser.uid,
    participants,
    memberNames,
    memberEmails,
    memberPhotos,
    lastMessage: '',
    lastMessageId: null,
    lastMessageSenderId: null,
    lastMessageAt: null,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  })

  return conversationRef.id
}

export async function addGroupMember(conversationId, currentUser, person) {
  const conversationRef = doc(db, 'conversations', conversationId)
  await runTransaction(db, async (transaction) => {
    const conversationSnapshot = await transaction.get(conversationRef)
    if (!conversationSnapshot.exists()) throw new Error('This group no longer exists.')
    const conversation = conversationSnapshot.data()
    if (conversation.type !== 'group' || !conversation.participants.includes(currentUser.uid)) {
      throw new Error('Only current group members can add people.')
    }
    if (conversation.participants.includes(person.uid)) return

    transaction.update(conversationRef, {
      participants: [...conversation.participants, person.uid].sort(),
      memberNames: { ...conversation.memberNames, [person.uid]: person.name },
      memberEmails: { ...conversation.memberEmails, [person.uid]: person.email || '' },
      memberPhotos: { ...conversation.memberPhotos, [person.uid]: person.photoURL || '' },
      updatedAt: serverTimestamp(),
    })
  })
}

export async function removeGroupMember(conversationId, currentUser, memberId) {
  const conversationRef = doc(db, 'conversations', conversationId)
  await runTransaction(db, async (transaction) => {
    const conversationSnapshot = await transaction.get(conversationRef)
    if (!conversationSnapshot.exists()) throw new Error('This group no longer exists.')
    const conversation = conversationSnapshot.data()
    if (conversation.type !== 'group' || !conversation.participants.includes(currentUser.uid)) {
      throw new Error('Only current group members can remove people.')
    }
    if (!conversation.participants.includes(memberId)) return
    if (conversation.participants.length <= 1) {
      throw new Error('This is the last member of the group.')
    }

    const participants = conversation.participants.filter((uid) => uid !== memberId)
    const memberNames = { ...conversation.memberNames }
    const memberEmails = { ...conversation.memberEmails }
    const memberPhotos = { ...conversation.memberPhotos }
    delete memberNames[memberId]
    delete memberEmails[memberId]
    delete memberPhotos[memberId]

    transaction.update(conversationRef, {
      participants,
      memberNames,
      memberEmails,
      memberPhotos,
      updatedAt: serverTimestamp(),
    })
  })
}

export async function sendChatMessage(conversationId, user, profile, text, replyTo = null) {
  const batch = writeBatch(db)
  const messageRef = doc(collection(db, 'conversations', conversationId, 'messages'))
  const timestamp = serverTimestamp()

  batch.set(messageRef, {
    senderId: user.uid,
    senderName: profile?.name || user.displayName || user.email || 'ChatWave member',
    text,
    replyTo,
    reactions: {},
    deliveredBy: {},
    readBy: { [user.uid]: timestamp },
    createdAt: timestamp,
    deleted: false,
  })
  batch.update(doc(db, 'conversations', conversationId), {
    lastMessage: text,
    lastMessageId: messageRef.id,
    lastMessageSenderId: user.uid,
    lastMessageAt: timestamp,
    updatedAt: timestamp,
  })
  await batch.commit()
}

export async function markMessageDelivered(conversationId, messageId, userId) {
  const messageRef = doc(db, 'conversations', conversationId, 'messages', messageId)
  await runTransaction(db, async (transaction) => {
    const messageSnapshot = await transaction.get(messageRef)
    if (!messageSnapshot.exists()) throw new Error('This message no longer exists.')
    if (messageSnapshot.data().deliveredBy?.[userId]) return

    transaction.update(
      messageRef,
      new FieldPath('deliveredBy', userId),
      serverTimestamp()
    )
  })
}

export async function markMessagesDelivered(conversationId, userId, messages) {
  const undeliveredMessages = messages.filter((message) => (
    typeof message.from === 'string'
    && message.from !== userId
    && !message.deliveredBy?.[userId]
  ))
  if (!undeliveredMessages.length) return

  const batch = writeBatch(db)
  for (const message of undeliveredMessages) {
    batch.update(
      doc(db, 'conversations', conversationId, 'messages', message.id),
      new FieldPath('deliveredBy', userId),
      serverTimestamp()
    )
  }
  await batch.commit()
}

export async function markMessagesRead(conversationId, userId, messages) {
  const unreadMessages = messages.filter((message) => (
    message.from !== userId && !message.readBy?.[userId]
  ))
  if (!unreadMessages.length) return

  const batch = writeBatch(db)
  for (const message of unreadMessages) {
    batch.update(
      doc(db, 'conversations', conversationId, 'messages', message.id),
      new FieldPath('readBy', userId),
      serverTimestamp()
    )
  }
  await batch.commit()
}

export async function setTypingIndicator(conversationId, userId, isTyping) {
  const typingRef = doc(db, 'conversations', conversationId, 'typing', userId)
  if (isTyping) {
    await setDoc(typingRef, { uid: userId, updatedAt: serverTimestamp() })
  } else {
    await deleteDoc(typingRef)
  }
}

export async function toggleMessageReaction(conversationId, messageId, userId, emoji) {
  if (!allowedReactions.includes(emoji)) throw new Error('Unsupported reaction.')
  const messageRef = doc(db, 'conversations', conversationId, 'messages', messageId)

  await runTransaction(db, async (transaction) => {
    const messageSnapshot = await transaction.get(messageRef)
    if (!messageSnapshot.exists()) throw new Error('This message no longer exists.')
    const reactions = { ...(messageSnapshot.data().reactions || {}) }
    if (reactions[userId] === emoji) {
      delete reactions[userId]
    } else {
      reactions[userId] = emoji
    }
    transaction.update(messageRef, { reactions })
  })
}

export async function editChatMessage(conversationId, messageId, oldText, text) {
  const conversationRef = doc(db, 'conversations', conversationId)
  const messageRef = doc(db, 'conversations', conversationId, 'messages', messageId)
  await runTransaction(db, async (transaction) => {
    const [messageSnapshot, conversationSnapshot] = await Promise.all([
      transaction.get(messageRef),
      transaction.get(conversationRef),
    ])
    if (!messageSnapshot.exists()) throw new Error('This message no longer exists.')
    transaction.update(messageRef, { text, editedAt: serverTimestamp() })
    const conversation = conversationSnapshot.data()
    const isLastMessage = conversation?.lastMessageId
      ? conversation.lastMessageId === messageId
      : conversation?.lastMessage === oldText
    if (conversationSnapshot.exists() && isLastMessage) {
      transaction.update(conversationRef, {
        lastMessage: text,
        updatedAt: serverTimestamp(),
      })
    }
  })
}

export async function deleteChatMessage(conversationId, messageId, messageText) {
  const conversationRef = doc(db, 'conversations', conversationId)
  const messageRef = doc(db, 'conversations', conversationId, 'messages', messageId)
  await runTransaction(db, async (transaction) => {
    const [messageSnapshot, conversationSnapshot] = await Promise.all([
      transaction.get(messageRef),
      transaction.get(conversationRef),
    ])
    if (!messageSnapshot.exists()) throw new Error('This message no longer exists.')
    transaction.update(messageRef, {
      text: '',
      deleted: true,
      deletedAt: serverTimestamp(),
    })
    const conversation = conversationSnapshot.data()
    const isLastMessage = conversation?.lastMessageId
      ? conversation.lastMessageId === messageId
      : conversation?.lastMessage === messageText
    if (conversationSnapshot.exists() && isLastMessage) {
      transaction.update(conversationRef, {
        lastMessage: 'Message deleted',
        updatedAt: serverTimestamp(),
      })
    }
  })
}
