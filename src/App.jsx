import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signOut,
  updateProfile,
} from 'firebase/auth'
import {
  collection,
  doc,
  FieldPath,
  getDocs,
  getDoc,
  getFirestore,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  where,
  writeBatch,
} from 'firebase/firestore'
import { getDownloadURL, ref, uploadBytes } from 'firebase/storage'
import AuthScreen from './AuthScreen.jsx'
import GroupManager from './components/GroupManager.jsx'
import People from './components/People.jsx'
import SettingsDashboard from './components/SettingsDashboard.jsx'
import { app, auth, storage } from './firebase.js'
import { DEFAULT_SETTINGS } from './settingsDefaults.js'
import {
  addGroupMember,
  createGroupConversation,
  deleteChatMessage,
  editChatMessage,
  markMessagesDelivered,
  markMessagesRead,
  removeGroupMember,
  sendChatMessage,
  setTypingIndicator,
  startConversation,
  toggleMessageReaction,
  watchConversations,
  watchMessages,
  watchTyping,
} from './services/chatService.js'
import './App.css'

const db = getFirestore(app)

async function savePublicProfile(uid, profile) {
  const profileRef = doc(db, 'publicProfiles', uid)
  const profileFields = {
    uid,
    name: profile.name,
    nameLower: profile.name.toLowerCase(),
    email: profile.email,
    emailLower: profile.email.toLowerCase(),
    about: profile.about || '',
    photoURL: profile.photoURL || '',
    searchable: profile.preferences?.privacy?.showInSearch !== false,
    updatedAt: serverTimestamp(),
  }

  await runTransaction(db, async (transaction) => {
    const profileSnapshot = await transaction.get(profileRef)
    if (profileSnapshot.exists()) {
      const existingCreatedAt = profileSnapshot.get('createdAt')
      transaction.update(profileRef, {
        ...profileFields,
        ...(!existingCreatedAt?.toDate ? { createdAt: serverTimestamp() } : {}),
      })
    } else {
      transaction.set(profileRef, {
        ...profileFields,
        createdAt: serverTimestamp(),
      })
    }
  })
}

const icons = {
  grid: <><rect x="3.5" y="3.5" width="7" height="7" rx="1.5" /><rect x="13.5" y="3.5" width="7" height="7" rx="1.5" /><rect x="3.5" y="13.5" width="7" height="7" rx="1.5" /><rect x="13.5" y="13.5" width="7" height="7" rx="1.5" /></>,
  chat: <><path d="M20 11.5a7.5 7.5 0 0 1-7.5 7.5 8 8 0 0 1-3.5-.8L4 20l1.5-4.3a7.5 7.5 0 1 1 14.5-4.2Z" /><path d="M8 11.5h8M8 8.5h5" /></>,
  users: <><path d="M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" /><circle cx="10" cy="7" r="4" /><path d="M20 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8" /></>,
  calendar: <><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M16 3v4M8 3v4M3 10h18" /></>,
  settings: <><circle cx="12" cy="12" r="3" /><path d="m19.4 15 .1.1 1.4 1.1-1.4 2.4-1.7-.7a8 8 0 0 1-1.7 1l-.3 1.8h-2.8l-.3-1.8a8 8 0 0 1-1.7-1l-1.7.7-1.4-2.4 1.4-1.1a7 7 0 0 1 0-2l-1.4-1.1 1.4-2.4 1.7.7a8 8 0 0 1 1.7-1l.3-1.8h2.8l.3 1.8a8 8 0 0 1 1.7 1l1.7-.7 1.4 2.4-1.4 1.1a7 7 0 0 1 0 2Z" /></>,
  search: <><circle cx="10.8" cy="10.8" r="6.8" /><path d="m16 16 4 4" /></>,
  plus: <path d="M12 5v14M5 12h14" />,
  more: <><circle cx="5" cy="12" r="1" /><circle cx="12" cy="12" r="1" /><circle cx="19" cy="12" r="1" /></>,
  phone: <path d="M21 16.4v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 1.1 3.7 2 2 0 0 1 3.1 1.5h3a2 2 0 0 1 2 1.7l.5 2.8a2 2 0 0 1-.6 1.9L6.7 9.2a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 1.9-.6l2.8.5a2 2 0 0 1 1.7 2.6Z" />,
  video: <><rect x="3" y="6" width="13" height="12" rx="2" /><path d="m16 10 5-3v10l-5-3" /></>,
  paperclip: <path d="m21 11.5-8.6 8.6a5.5 5.5 0 0 1-7.8-7.8l9.2-9.2a3.7 3.7 0 0 1 5.2 5.2l-9.2 9.2a1.8 1.8 0 0 1-2.6-2.6l8.5-8.5" />,
  smile: <><circle cx="12" cy="12" r="9" /><path d="M8 14s1.5 2 4 2 4-2 4-2M9 9h.01M15 9h.01" /></>,
  send: <><path d="m22 2-7 20-4-9-9-4Z" /><path d="M22 2 11 13" /></>,
  arrow: <path d="m15 18-6-6 6-6" />,
  check: <><path d="m5 12 4 4L19 6" /><path d="m3 12 4 4" /></>,
  star: <path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2-5.6-3-5.6 3 1.1-6.2L3 9.6l6.2-.9L12 3Z" />,
  logout: <><path d="M10 17l5-5-5-5" /><path d="M15 12H3" /><path d="M12 3h6a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-6" /></>,
}

function Icon({ name, size = 20, ...props }) {
  return (
    <svg
      aria-hidden="true"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      {...props}
    >
      {icons[name]}
    </svg>
  )
}

function Avatar({ chat, size = '' }) {
  return chat.photoURL
    ? <img className={`avatar avatar-photo ${size}`} src={chat.photoURL} alt="" />
    : <div className={`avatar avatar-${chat.color} ${size}`}>{chat.initials}</div>
}

function ChatDashboard({
  user,
  profile,
  onLogout,
  onUpdateProfile,
  onUpdateSettings,
  onResetPassword,
  profileSyncError,
  logoutError,
}) {
  const [chats, setChats] = useState([])
  const [activeId, setActiveId] = useState(null)
  const [messageState, setMessageState] = useState({ conversationId: null, items: [] })
  const [search, setSearch] = useState('')
  const [draft, setDraft] = useState('')
  const [replyingTo, setReplyingTo] = useState(null)
  const [editingMessageId, setEditingMessageId] = useState('')
  const [editDraft, setEditDraft] = useState('')
  const [reactionPickerId, setReactionPickerId] = useState('')
  const [typingUserIds, setTypingUserIds] = useState([])
  const [conversationSearchOpen, setConversationSearchOpen] = useState(false)
  const [conversationSearch, setConversationSearch] = useState('')
  const [mobileChatOpen, setMobileChatOpen] = useState(false)
  const [activeNav, setActiveNav] = useState('Messages')
  const [chatLoading, setChatLoading] = useState(true)
  const [sending, setSending] = useState(false)
  const [chatError, setChatError] = useState('')
  const [groupManagerOpen, setGroupManagerOpen] = useState(false)
  const [profileSaving, setProfileSaving] = useState(false)
  const [profileSaveError, setProfileSaveError] = useState('')
  const notificationSeenRef = useRef(new Set())
  const notificationInitializedRef = useRef(new Set())
  const receiptSeenMessagesRef = useRef(new Map())

  useEffect(() => watchConversations(user.uid, (conversations) => {
    setChats(conversations)
    setChatLoading(false)
    setActiveId((currentId) => (
      currentId && conversations.some((conversation) => conversation.id === currentId)
        ? currentId
        : conversations[0]?.id ?? null
    ))
  }, (error) => {
    setChatError(`Couldn't load conversations. ${getErrorMessage(error)}`)
    setChatLoading(false)
  }), [user.uid])

  const activeChat = chats.find((chat) => chat.id === activeId)
  const activeConversationId = activeChat?.id
  const messages = messageState.conversationId === activeConversationId
    ? messageState.items
    : []
  useEffect(() => {
    if (!activeConversationId) return undefined

    return watchMessages(activeConversationId, (items) => {
      setMessageState({ conversationId: activeConversationId, items })
      const seenMessageIds = receiptSeenMessagesRef.current.get(activeConversationId) || new Set()
      const newMessages = items.filter((message) => !seenMessageIds.has(message.id))
      receiptSeenMessagesRef.current.set(
        activeConversationId,
        new Set(items.map((message) => message.id))
      )

      if (
        profile.preferences?.privacy?.readReceipts === false
        && newMessages.length
      ) {
        void markMessagesDelivered(activeConversationId, user.uid, newMessages).catch((error) => {
          setChatError(`Couldn't update delivery receipts. ${getErrorMessage(error)}`)
        })
      }
      const newestMessage = items.at(-1)
      const previousMessageId = notificationSeenRef.current.get(activeConversationId)
      const firstSnapshot = !notificationInitializedRef.current.has(activeConversationId)
      notificationInitializedRef.current.add(activeConversationId)
      if (newestMessage) {
        notificationSeenRef.current.set(activeConversationId, newestMessage.id)
      }
      if (
        !firstSnapshot
        && newestMessage
        && newestMessage.id !== previousMessageId
        && newestMessage.from !== user.uid
        && profile.preferences?.notifications?.messages !== false
        && document.hidden
        && 'Notification' in window
        && Notification.permission === 'granted'
      ) {
        const notification = new Notification(newestMessage.senderName, {
          body: newestMessage.deleted ? 'A message was deleted.' : newestMessage.text,
        })
        notification.onclick = () => {
          window.focus()
          setActiveNav('Messages')
          setMobileChatOpen(true)
          notification.close()
        }
      }
      if (profile.preferences?.privacy?.readReceipts !== false) {
        void markMessagesRead(activeConversationId, user.uid, items).catch((error) => {
          setChatError(`Couldn't update read receipts. ${getErrorMessage(error)}`)
        })
      }
    }, (error) => {
      setChatError(`Couldn't load messages. ${getErrorMessage(error)}`)
    })
  }, [
    activeConversationId,
    profile.preferences?.notifications?.messages,
    profile.preferences?.privacy?.readReceipts,
    user.uid,
  ])

  useEffect(() => {
    if (!activeConversationId) return undefined

    return watchTyping(activeConversationId, user.uid, setTypingUserIds, (error) => {
      setChatError(`Couldn't load typing status. ${getErrorMessage(error)}`)
    })
  }, [activeConversationId, profile.preferences?.notifications?.messages, profile.preferences?.privacy?.readReceipts, user.uid])

  const isTyping = activeNav === 'Messages' && Boolean(draft.trim())
  useEffect(() => {
    if (!activeConversationId || !isTyping) return undefined

    const updateTyping = () => {
      void setTypingIndicator(activeConversationId, user.uid, true).catch((error) => {
        setChatError(`Couldn't update typing status. ${getErrorMessage(error)}`)
      })
    }
    updateTyping()
    const heartbeat = setInterval(updateTyping, 3000)

    return () => {
      clearInterval(heartbeat)
      void setTypingIndicator(activeConversationId, user.uid, false).catch((error) => {
        setChatError(`Couldn't clear typing status. ${getErrorMessage(error)}`)
      })
    }
  }, [activeConversationId, isTyping, user.uid])

  const profileName = typeof profile?.name === 'string' && profile.name.trim()
    ? profile.name.trim()
    : user.displayName || user.email || 'Your profile'
  const profileInitials = profileName
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0])
    .join('')
    .toUpperCase()
  const filteredChats = useMemo(() => {
    const query = search.trim().toLowerCase()
    return chats.filter((chat) => {
      const matchesSearch = !query || chat.name.toLowerCase().includes(query)
      return matchesSearch
    })
  }, [chats, search])
  const searchTerm = conversationSearch.trim().toLowerCase()
  const filteredMessages = messages.filter((message) => (
    !searchTerm || message.text.toLowerCase().includes(searchTerm)
  ))
  const typingNames = typingUserIds
    .map((uid) => activeChat?.members.find((member) => member.uid === uid)?.name)
    .filter(Boolean)

  async function handleSaveProfile(changes) {
    setProfileSaving(true)
    setProfileSaveError('')
    try {
      await onUpdateProfile(changes)
      return true
    } catch (error) {
      setProfileSaveError(getErrorMessage(error))
      return false
    } finally {
      setProfileSaving(false)
    }
  }

  function selectChat(id) {
    setActiveId(id)
    setMobileChatOpen(true)
  }

  async function handleStartChat(person) {
    const conversationId = await startConversation(user, profile, person)
    setChatError('')
    setActiveId(conversationId)
    setActiveNav('Messages')
    setMobileChatOpen(true)
  }

  async function handleCreateGroup(people, title) {
    const conversationId = await createGroupConversation(user, profile, people, title)
    setActiveId(conversationId)
    setActiveNav('Messages')
    setMobileChatOpen(true)
  }

  async function handleAddGroupMember(conversationId, person) {
    await addGroupMember(conversationId, user, person)
  }

  async function handleRemoveGroupMember(conversationId, member) {
    await removeGroupMember(conversationId, user, member.uid)
    if (member.uid === user.uid) setGroupManagerOpen(false)
  }

  async function sendMessage(event) {
    event.preventDefault()
    const text = draft.trim()
    if (!text || !activeChat) return
    setSending(true)
    setChatError('')
    try {
      const replyTo = replyingTo
        ? {
            id: replyingTo.id,
            text: replyingTo.text,
            senderId: replyingTo.from,
            senderName: replyingTo.senderName,
          }
        : null
      await sendChatMessage(activeChat.id, user, profile, text, replyTo)
      setDraft('')
      setReplyingTo(null)
    } catch (error) {
      setChatError(`Couldn't send your message. ${getErrorMessage(error)}`)
    } finally {
      setSending(false)
    }
  }

  async function handleReaction(message, emoji) {
    try {
      await toggleMessageReaction(activeChat.id, message.id, user.uid, emoji)
      setReactionPickerId('')
    } catch (error) {
      setChatError(`Couldn't react to this message. ${getErrorMessage(error)}`)
    }
  }

  async function handleEditMessage(messageId) {
    const text = editDraft.trim()
    if (!text) return
    const message = messages.find((item) => item.id === messageId)
    if (!message) return
    try {
      await editChatMessage(activeChat.id, messageId, message.text, text)
      setEditingMessageId('')
      setEditDraft('')
    } catch (error) {
      setChatError(`Couldn't edit this message. ${getErrorMessage(error)}`)
    }
  }

  async function handleDeleteMessage(messageId) {
    if (!window.confirm('Delete this message for everyone?')) return
    const message = messages.find((item) => item.id === messageId)
    if (!message) return
    try {
      await deleteChatMessage(activeChat.id, messageId, message.text)
    } catch (error) {
      setChatError(`Couldn't delete this message. ${getErrorMessage(error)}`)
    }
  }

  return (
    <main className={`app-shell ${profile.preferences?.chat?.compactMode ? 'compact-chat' : ''}`}>
      <aside className="nav-rail" aria-label="Main navigation">
        <button className="brand-mark" aria-label="Chatwave home">
          <span className="brand-orb"><Icon name="chat" size={22} /></span>
        </button>
        <nav className="rail-links">
          {[
            ['grid', 'Home'],
            ['chat', 'Messages'],
            ['users', 'People'],
            ['calendar', 'Schedule'],
          ].map(([icon, label]) => (
            <button
              className={`rail-button ${activeNav === label ? 'selected' : ''}`}
              key={label}
              onClick={() => setActiveNav(label)}
              aria-label={label}
              title={label}
            >
              <Icon name={icon} />
              {label === 'Messages' && <span className="rail-indicator" />}
            </button>
          ))}
        </nav>
        <div className="rail-bottom">
          <button
            className={`rail-button ${activeNav === 'Settings' ? 'selected' : ''}`}
            onClick={() => setActiveNav('Settings')}
            aria-label="Settings"
            title="Settings"
          >
            <Icon name="settings" />
          </button>
          <button
            className="rail-button"
            onClick={onLogout}
            aria-label="Sign out"
            title="Sign out"
          >
            <Icon name="logout" />
          </button>
          <button
            className="profile-button"
            aria-label={`Edit profile for ${profileName}`}
            title={profileName}
            onClick={() => setActiveNav('Settings')}
          >
            {profile?.photoURL
              ? <img className="profile-avatar profile-photo" src={profile.photoURL} alt="" />
              : <span className="profile-avatar">{profileInitials}</span>}
            <span className="online-dot" />
          </button>
        </div>
      </aside>

      {(logoutError || chatError || profileSyncError) && (
        <div className="dashboard-alert" role="alert">
          {logoutError || chatError || profileSyncError}
        </div>
      )}

      {activeNav === 'People' ? (
        <People
          currentUser={user}
          onStartChat={handleStartChat}
          onCreateGroup={handleCreateGroup}
        />
      ) : activeNav === 'Settings' ? (
        <SettingsDashboard
          user={user}
          profile={profile || user}
          busy={profileSaving}
          error={profileSaveError}
          onSaveProfile={handleSaveProfile}
          onSaveSettings={onUpdateSettings}
          onResetPassword={onResetPassword}
        />
      ) : (
  <>

      <section className={`chat-sidebar ${mobileChatOpen ? 'mobile-hidden' : ''}`} aria-label="Conversations">
        <header className="sidebar-heading">
          <div className="heading-copy">
            <p className="eyebrow">YOUR SPACE</p>
            <h1>Messages<span className="heading-count">{chats.length}</span></h1>
          </div>
          <button
            className="icon-button new-chat-button"
            aria-label="Start a new chat"
            title="Start a new chat"
            onClick={() => setActiveNav('People')}
          >
            <Icon name="plus" size={19} />
          </button>
        </header>

        <label className="search-field">
          <Icon name="search" size={18} />
          <input
            type="search"
            placeholder="Search conversations"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
          <kbd>⌘ K</kbd>
        </label>

        <div className="list-toolbar">
          <div className="filter-tabs" role="tablist" aria-label="Filter conversations">
            <button role="tab" aria-selected="true" className="active">All messages</button>
          </div>
          <button className="icon-button small-icon-button" aria-label="More conversation options">
            <Icon name="more" size={19} />
          </button>
        </div>

        <div className="chat-list">
          {chatLoading ? (
            <div className="empty-search"><span>Loading conversations...</span></div>
          ) : filteredChats.length ? filteredChats.map((chat) => {
            return (
              <button
                className={`chat-row ${activeId === chat.id ? 'active' : ''}`}
                key={chat.id}
                onClick={() => selectChat(chat.id)}
              >
                <span className="avatar-wrap">
                  <Avatar chat={chat} />
                  {chat.status === 'Online' && <span className="avatar-online" />}
                </span>
                <span className="chat-row-body">
                  <span className="chat-row-top">
                    <span className="chat-name">{chat.name}</span>
                    <span className="chat-time">{chat.time}</span>
                  </span>
                  <span className="chat-row-bottom">
                    <span className="last-message">{chat.lastMessage}</span>
                  </span>
                </span>
              </button>
            )
          }) : (
            <div className="empty-search">
              <span className="empty-search-icon"><Icon name="search" /></span>
              <strong>No conversations found</strong>
              <span>Try another name or search term.</span>
            </div>
          )}
        </div>
        <footer className="sidebar-footer">
          <span className="footer-pulse" />
          <span>All caught up</span>
          <span className="footer-divider">·</span>
          <span>Synced just now</span>
        </footer>
      </section>

      <section className={`conversation ${mobileChatOpen ? 'mobile-open' : ''}`} aria-label="Chat conversation">
        {activeChat ? (
          <>
            <header className="conversation-header">
              <button className="mobile-back icon-button" onClick={() => setMobileChatOpen(false)} aria-label="Back to conversations">
                <Icon name="arrow" size={20} />
              </button>
              <Avatar chat={activeChat} />
              <div className="contact-heading">
                <h2>{activeChat.name}</h2>
                <span className="contact-status">
                  {typingNames.length
                    ? `${typingNames.slice(0, 2).join(', ')}${typingNames.length > 2 ? ' and others' : ''} typing...`
                    : activeChat.status}
                </span>
              </div>
              <div className="conversation-actions">
                <button
                  className={`icon-button action-button ${conversationSearchOpen ? 'selected' : ''}`}
                  aria-label="Search this conversation"
                  title="Search this conversation"
                  onClick={() => {
                    setConversationSearchOpen((open) => !open)
                    setConversationSearch('')
                  }}
                >
                  <Icon name="search" />
                </button>
                {activeChat.isGroup && (
                  <button
                    className="icon-button action-button"
                    aria-label="Manage group members"
                    title="Manage group members"
                    onClick={() => setGroupManagerOpen(true)}
                  >
                    <Icon name="users" />
                  </button>
                )}
                <button className="icon-button action-button" aria-label="Start a voice call" title="Voice call"><Icon name="phone" /></button>
                <button className="icon-button action-button" aria-label="Start a video call" title="Video call"><Icon name="video" /></button>
                <span className="action-divider" />
                <button className="icon-button action-button more-action" aria-label="More options" title="More options"><Icon name="more" /></button>
              </div>
            </header>

            {conversationSearchOpen && (
              <label className="conversation-search">
                <Icon name="search" size={17} />
                <input
                  autoFocus
                  type="search"
                  value={conversationSearch}
                  onChange={(event) => setConversationSearch(event.target.value)}
                  placeholder="Search recent messages in this chat"
                  aria-label="Search recent messages in this chat"
                />
                <span>{searchTerm ? `${filteredMessages.length} results` : 'Latest 200'}</span>
              </label>
            )}

            <div className="message-scroll">
              <div className="message-date"><span />Conversation<span /></div>
              <div className="message-stream">
                {filteredMessages.length === 0 ? (
                  <p className="message-search-empty">
                    {searchTerm ? 'No matching messages.' : 'No messages yet. Send the first message.'}
                  </p>
                ) : filteredMessages.map((message, index) => {
                  const isMe = message.from === user.uid
                  const previous = filteredMessages[index - 1]
                  const grouped = previous?.from === message.from
                  const sender = activeChat.members.find((member) => member.uid === message.from)
                  const senderName = message.senderName || sender?.name || activeChat.name
                  const reactions = Object.entries(message.reactions).reduce((summary, [uid, emoji]) => {
                    const reaction = summary[emoji] || { count: 0, mine: false }
                    reaction.count += 1
                    reaction.mine ||= uid === user.uid
                    summary[emoji] = reaction
                    return summary
                  }, {})
                  const others = activeChat.participants.filter((participantId) => participantId !== user.uid)
                  const seenCount = others.filter((participantId) => message.readBy[participantId]).length
                  const deliveredCount = others.filter(
                    (participantId) => message.deliveredBy?.[participantId]
                  ).length
                  const deliveryState = message.pending
                    ? { className: 'pending', symbol: '…', label: 'Sending' }
                    : seenCount > 0
                      ? {
                        className: 'read',
                        symbol: '✓✓',
                        label: activeChat.isGroup ? `Read by ${seenCount}` : 'Read',
                      }
                      : deliveredCount > 0
                        ? {
                            className: 'delivered',
                            symbol: '✓✓',
                            label: activeChat.isGroup ? `Delivered to ${deliveredCount}` : 'Delivered',
                          }
                        : { className: 'sent', symbol: '✓', label: 'Sent' }

                  return (
                    <div className={`message-line ${isMe ? 'outgoing' : 'incoming'} ${grouped ? 'grouped' : ''}`} key={message.id}>
                      {!isMe && !grouped && (
                        <Avatar
                          chat={{
                            ...activeChat,
                            ...sender,
                            initials: senderName.split(/\s+/).slice(0, 2).map((part) => part[0]).join('').toUpperCase(),
                          }}
                          size="message-avatar"
                        />
                      )}
                      {!isMe && grouped && <span className="avatar-spacer" />}
                      <div className="message-content">
                        {!grouped && <span className="message-author">{isMe ? 'You' : senderName}</span>}

                        {editingMessageId === message.id ? (
                          <form
                            className="edit-message-form"
                            onSubmit={(event) => {
                              event.preventDefault()
                              void handleEditMessage(message.id)
                            }}
                          >
                            <input
                              autoFocus
                              maxLength={4000}
                              value={editDraft}
                              onChange={(event) => setEditDraft(event.target.value)}
                              aria-label="Edit message"
                            />
                            <button type="submit" disabled={!editDraft.trim()}>Save</button>
                            <button type="button" onClick={() => setEditingMessageId('')}>Cancel</button>
                          </form>
                        ) : (
                          <>
                            {message.replyTo && (
                              <div className="reply-quote">
                                <strong>{message.replyTo.senderName || 'Reply'}</strong>
                                <span>{message.replyTo.text}</span>
                              </div>
                            )}
                            <div className={`message-bubble ${isMe ? 'mine' : 'theirs'} ${message.deleted ? 'deleted-message' : ''}`}>
                              {message.deleted ? 'This message was deleted.' : message.text}
                              {message.edited && !message.deleted && <span className="edited-label"> (edited)</span>}
                            </div>
                            {Object.keys(reactions).length > 0 && (
                              <div className="message-reactions" aria-label="Message reactions">
                                {Object.entries(reactions).map(([emoji, reaction]) => (
                                  <button
                                    type="button"
                                    key={emoji}
                                    className={reaction.mine ? 'mine' : ''}
                                    onClick={() => void handleReaction(message, emoji)}
                                    aria-label={`${emoji}, ${reaction.count} reactions`}
                                  >
                                    {emoji} {reaction.count}
                                  </button>
                                ))}
                              </div>
                            )}
                            <div className="message-time">
                              {message.time}
                              {isMe && !message.deleted && (
                                <span
                                  className={`delivery-receipt delivery-receipt-${deliveryState.className}`}
                                  aria-label={deliveryState.label}
                                  title={deliveryState.label}
                                >
                                  {deliveryState.symbol}
                                  {activeChat.isGroup && seenCount + deliveredCount > 0
                                    ? ` ${deliveryState.label}`
                                    : ''}
                                </span>
                              )}
                            </div>
                            {!message.deleted && (
                              <div className="message-actions">
                                <button type="button" onClick={() => setReplyingTo(message)}>Reply</button>
                                <button
                                  type="button"
                                  aria-label="Add reaction"
                                  onClick={() => setReactionPickerId(
                                    reactionPickerId === message.id ? '' : message.id
                                  )}
                                >
                                  <Icon name="smile" size={15} />
                                </button>
                                {reactionPickerId === message.id && (
                                  <div className="reaction-picker">
                                    {['👍', '❤️', '😂', '😮', '😢', '🙏'].map((emoji) => (
                                      <button
                                        type="button"
                                        key={emoji}
                                        aria-label={`React with ${emoji}`}
                                        onClick={() => void handleReaction(message, emoji)}
                                      >
                                        {emoji}
                                      </button>
                                    ))}
                                  </div>
                                )}
                                {isMe && (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setEditDraft(message.text)
                                        setEditingMessageId(message.id)
                                      }}
                                    >
                                      Edit
                                    </button>
                                    <button type="button" onClick={() => void handleDeleteMessage(message.id)}>
                                      Delete
                                    </button>
                                  </>
                                )}
                              </div>
                            )}
                          </>
                        )}
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>

            <div className="composer-wrap">
              {replyingTo && (
                <div className="reply-composer">
                  <div>
                    <strong>Replying to {replyingTo.senderName || 'message'}</strong>
                    <span>{replyingTo.deleted ? 'This message was deleted.' : replyingTo.text}</span>
                  </div>
                  <button type="button" onClick={() => setReplyingTo(null)} aria-label="Cancel reply">×</button>
                </div>
              )}
              <form className="message-composer" onSubmit={sendMessage}>
                <button type="button" className="composer-tool attach-tool" aria-label="Attach a file">
                  <Icon name="paperclip" size={19} />
                </button>
                <textarea
                  value={draft}
                  maxLength={4000}
                  onChange={(event) => setDraft(event.target.value)}
                  onKeyDown={(event) => {
                    if (
                      event.key === 'Enter'
                      && !event.shiftKey
                      && !event.nativeEvent.isComposing
                      && profile.preferences?.chat?.enterToSend !== false
                    ) {
                      event.preventDefault()
                      event.currentTarget.form.requestSubmit()
                    }
                  }}
                  placeholder={`Message ${activeChat.name.split(' ')[0]}...`}
                  aria-label="Write a message"
                />
                <button type="button" className="composer-tool emoji-tool" aria-label="Add emoji">
                  <Icon name="smile" size={19} />
                </button>
                <button className="send-button" type="submit" disabled={!draft.trim() || sending} aria-label="Send message">
                  <Icon name="send" size={17} />
                  <span>Send</span>
                </button>
              </form>
              <p className="composer-hint">Press <kbd>Enter</kbd> to send <span>·</span> <kbd>Shift + Enter</kbd> for a new line</p>
            </div>
          </>
        ) : (
          <div className="empty-conversation">
            <span className="empty-mark"><Icon name="chat" size={30} /></span>
            <h2>Your conversations, all in one place</h2>
            <p>Choose a conversation to pick up where you left off.</p>
          </div>
        )}
      </section>
      {groupManagerOpen && activeChat?.isGroup && (
        <GroupManager
          currentUser={user}
          chat={activeChat}
          onAdd={handleAddGroupMember}
          onRemove={handleRemoveGroupMember}
          onClose={() => setGroupManagerOpen(false)}
        />
      )}
    </>
  )}
    </main>
  )
}

function getErrorMessage(error) {
  switch (error?.code) {
    case 'auth/email-already-in-use':
      return 'An account already exists for this email. Try signing in instead.'
    case 'auth/invalid-credential':
    case 'auth/user-not-found':
    case 'auth/wrong-password':
      return 'The email or password is incorrect.'
    case 'auth/weak-password':
      return 'Choose a password with at least 6 characters.'
    case 'auth/invalid-email':
      return 'Enter a valid email address.'
    case 'auth/too-many-requests':
      return 'There have been too many attempts. Please wait and try again.'
    case 'auth/network-request-failed':
      return 'Could not reach Firebase. Check your internet connection and try again.'
    case 'auth/operation-not-allowed':
      return 'Email/password sign-in is disabled. Enable it in Firebase Authentication settings.'
    case 'permission-denied':
      return 'Firestore denied access. Publish the provided Firestore rules and try again.'
    default:
      return error instanceof Error ? error.message : 'Something went wrong. Please try again.'
  }
}

function App() {
  const [user, setUser] = useState(null)
  const [profile, setProfile] = useState(null)
  const [authLoading, setAuthLoading] = useState(true)
  const [profileLoading, setProfileLoading] = useState(false)
  const [profileError, setProfileError] = useState('')
  const [profileSyncError, setProfileSyncError] = useState('')
  const [authError, setAuthError] = useState('')
  const [logoutError, setLogoutError] = useState('')
  const [authBusy, setAuthBusy] = useState(false)

  const loadProfile = useCallback(async (firebaseUser) => {
    setProfile(null)
    setProfileLoading(true)
    setProfileError('')
    setProfileSyncError('')

    try {
      const profileSnapshot = await getDoc(doc(db, 'users', firebaseUser.uid))
      const savedProfile = profileSnapshot.exists() ? profileSnapshot.data() : null
      if (auth.currentUser?.uid !== firebaseUser.uid) return

      const profileData = savedProfile ?? {
        uid: firebaseUser.uid,
        name: firebaseUser.displayName || '',
        email: firebaseUser.email || '',
        about: '',
        photoURL: '',
        preferences: DEFAULT_SETTINGS,
      }
      profileData.name = typeof profileData.name === 'string'
        ? profileData.name
        : firebaseUser.displayName || ''
      profileData.email = typeof profileData.email === 'string'
        ? profileData.email
        : firebaseUser.email || ''
      profileData.about = typeof profileData.about === 'string' ? profileData.about : ''
      profileData.photoURL = typeof profileData.photoURL === 'string' ? profileData.photoURL : ''
      profileData.preferences = {
        privacy: { ...DEFAULT_SETTINGS.privacy, ...profileData.preferences?.privacy },
        chat: { ...DEFAULT_SETTINGS.chat, ...profileData.preferences?.chat },
        notifications: {
          ...DEFAULT_SETTINGS.notifications,
          ...profileData.preferences?.notifications,
        },
      }
      if (savedProfile) {
        const publicName = profileData.name.trim() || firebaseUser.displayName || 'ChatWave member'
        const publicEmail = firebaseUser.email || profileData.email
        try {
          await savePublicProfile(firebaseUser.uid, {
            ...profileData,
            name: publicName,
            email: publicEmail,
          })
        } catch (error) {
          if (auth.currentUser?.uid === firebaseUser.uid) {
            setProfileSyncError(
              `Your profile loaded, but your searchable profile could not sync. ${getErrorMessage(error)}`
            )
          }
        }
      }
      if (auth.currentUser?.uid !== firebaseUser.uid) return

      setProfile(profileData)
    } catch (error) {
      if (auth.currentUser?.uid === firebaseUser.uid) {
        setProfileError(`We couldn't load your Firestore profile. Check your connection and Firestore rules. ${getErrorMessage(error)}`)
      }
    } finally {
      if (auth.currentUser?.uid === firebaseUser.uid) {
        setProfileLoading(false)
      }
    }
  }, [])

  useEffect(() => onAuthStateChanged(auth, (firebaseUser) => {
    setUser(firebaseUser)
    setAuthLoading(false)
    setAuthError('')
    setLogoutError('')

    if (firebaseUser) {
      void loadProfile(firebaseUser)
    } else {
      setProfile(null)
      setProfileLoading(false)
      setProfileError('')
      setProfileSyncError('')
    }
  }), [loadProfile])

  
async function handleAuthSubmit({ mode, name, email, password }) {
  setAuthBusy(true)
  setAuthError('')

  try {
    if (mode === 'signup') {
      const credential = await createUserWithEmailAndPassword(
        auth,
        email.trim(),
        password
      )

      const profileData = {
        uid: credential.user.uid,
        name: name.trim(),
        email: credential.user.email || email.trim(),
        about: '',
        photoURL: '',
        preferences: DEFAULT_SETTINGS,
      }

      try {
        await updateProfile(credential.user, {
          displayName: profileData.name,
        })

        await setDoc(doc(db, 'users', credential.user.uid), {
          ...profileData,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })

        await savePublicProfile(
          credential.user.uid,
          profileData
        )

      } catch (error) {
        try {
          await signOut(auth)
        } catch (signOutError) {
          console.error(
            'Could not sign out after profile creation failed.',
            signOutError
          )
        }

        throw new Error(
          `Your account was created, but its Firestore profile could not be saved. ${getErrorMessage(error)}`,
          { cause: error }
        )
      }

      setProfile(profileData)
      setProfileError('')
      setProfileLoading(false)

    } else {
      await signInWithEmailAndPassword(auth, email.trim(), password)
    }

  } catch (error) {
    setAuthError(getErrorMessage(error))
  } finally {
    setAuthBusy(false)
  }
}


  async function handleLogout() {
    setLogoutError('')
    try {
      await signOut(auth)
    } catch (error) {
      setLogoutError(`Couldn't sign out. ${getErrorMessage(error)}`)
    }
  }

  async function retryProfileLoad() {
    if (user) await loadProfile(user)
  }

  async function handleProfileUpdate({ name, about, photoFile }) {
    const currentUser = auth.currentUser
    if (!currentUser || currentUser.uid !== user?.uid) {
      throw new Error('You must be signed in to update your profile.')
    }

    let photoURL = profile?.photoURL || ''
    if (photoFile) {
      if (!photoFile.type.startsWith('image/') || photoFile.size > 5 * 1024 * 1024) {
        throw new Error('Choose an image smaller than 5 MB.')
      }

      const fileExtension = photoFile.name.split('.').pop()?.replace(/[^a-zA-Z0-9]/g, '') || 'image'
      const photoRef = ref(storage, `profilePhotos/${currentUser.uid}/${Date.now()}.${fileExtension}`)
      const uploadedPhoto = await uploadBytes(photoRef, photoFile, {
        contentType: photoFile.type,
      })
      photoURL = await getDownloadURL(uploadedPhoto.ref)
    }

    const updatedProfile = { ...profile, name, about, photoURL }
    const batch = writeBatch(db)
    batch.update(doc(db, 'users', currentUser.uid), {
      name,
      about,
      photoURL,
      updatedAt: serverTimestamp(),
    })
    batch.update(doc(db, 'publicProfiles', currentUser.uid), {
      name,
      nameLower: name.toLowerCase(),
      about,
      photoURL,
      searchable: profile.preferences?.privacy?.showInSearch !== false,
      updatedAt: serverTimestamp(),
    })
    await batch.commit()
    setProfileSyncError('')
    setProfile(updatedProfile)
    await updateProfile(currentUser, { displayName: name })

    const conversations = await getDocs(query(
      collection(db, 'conversations'),
      where('participants', 'array-contains', currentUser.uid)
    ))
    for (let offset = 0; offset < conversations.docs.length; offset += 450) {
      const metadataBatch = writeBatch(db)
      for (const conversation of conversations.docs.slice(offset, offset + 450)) {
        metadataBatch.update(
          conversation.ref,
          new FieldPath('memberNames', currentUser.uid),
          name,
          new FieldPath('memberPhotos', currentUser.uid),
          photoURL
        )
      }
      await metadataBatch.commit()
    }
  }

  async function handleSettingsUpdate(preferences) {
    const currentUser = auth.currentUser
    if (!currentUser || currentUser.uid !== user?.uid) {
      throw new Error('You must be signed in to update your settings.')
    }

    await setDoc(doc(db, 'users', currentUser.uid), {
      preferences,
      updatedAt: serverTimestamp(),
    }, { merge: true })
    await savePublicProfile(currentUser.uid, { ...profile, preferences })
    setProfileSyncError('')
    setProfile((currentProfile) => ({ ...currentProfile, preferences }))
  }

  async function handlePasswordReset() {
    const currentUser = auth.currentUser
    if (!currentUser?.email || currentUser.uid !== user?.uid) {
      throw new Error('A signed-in email account is required to reset your password.')
    }
    await sendPasswordResetEmail(auth, currentUser.email)
  }


  if (authLoading || (user && profileLoading)) {
    return (
      <main className="auth-page">
        <p className="auth-loading" role="status">Loading your Chatwave account...</p>
      </main>
    )
  }

  if (!user) {
    return <AuthScreen busy={authBusy} error={authError} onSubmit={handleAuthSubmit} />
  }

  if (profileError) {
    return (
      <main className="auth-page">
        <section className="auth-card profile-load-error" role="alert">
          <h1>Profile unavailable</h1>
          <p>{profileError}</p>
          {logoutError && <p className="auth-error">{logoutError}</p>}
          <button className="auth-submit" type="button" onClick={retryProfileLoad}>Try again</button>
          <button className="auth-secondary" type="button" onClick={handleLogout}>Sign out</button>
        </section>
      </main>
    )
  }

  return (
    <ChatDashboard
      key={user.uid}
      user={user}
      profile={profile}
      onLogout={handleLogout}
      onUpdateProfile={handleProfileUpdate}
      onUpdateSettings={handleSettingsUpdate}
      onResetPassword={handlePasswordReset}
      profileSyncError={profileSyncError}
      logoutError={logoutError}
    />
  )
}

export default App
