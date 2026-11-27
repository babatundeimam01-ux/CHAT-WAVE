import { useState } from 'react'
import ProfileEditor from './ProfileEditor.jsx'
import { DEFAULT_SETTINGS } from '../settingsDefaults.js'

const sections = [
  ['dashboard', 'Settings dashboard'],
  ['profile', 'Edit profile'],
  ['privacy', 'Privacy settings'],
  ['security', 'Account security'],
  ['chat', 'Chat settings'],
  ['notifications', 'Notifications'],
  ['help', 'Storage and Help'],
]

function SettingsDashboard({
  user,
  profile,
  busy,
  error,
  onSaveProfile,
  onSaveSettings,
  onResetPassword,
}) {
  const [section, setSection] = useState('dashboard')
  const [settings, setSettings] = useState(() => ({
    privacy: { ...DEFAULT_SETTINGS.privacy, ...profile.preferences?.privacy },
    chat: { ...DEFAULT_SETTINGS.chat, ...profile.preferences?.chat },
    notifications: {
      ...DEFAULT_SETTINGS.notifications,
      ...profile.preferences?.notifications,
    },
  }))
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState('')
  const [saveMessage, setSaveMessage] = useState('')
  const [securityBusy, setSecurityBusy] = useState(false)
  const [securityMessage, setSecurityMessage] = useState('')
  const [securityError, setSecurityError] = useState('')

  function updateSetting(group, key, value) {
    setSettings((current) => ({
      ...current,
      [group]: { ...current[group], [key]: value },
    }))
    setSaveMessage('')
  }

  async function enableMessageNotifications(enabled) {
    setSaveError('')
    if (enabled) {
      if (!('Notification' in window)) {
        setSaveError('This browser does not support desktop notifications.')
        return
      }
      let permission = Notification.permission
      if (permission !== 'granted') {
        try {
          permission = await Notification.requestPermission()
        } catch {
          setSaveError('Could not request notification permission from this browser.')
          return
        }
      }
      if (permission !== 'granted') {
        setSaveError('Allow notifications in your browser to enable this setting.')
        return
      }
    }
    updateSetting('notifications', 'messages', enabled)
  }

  async function saveSettings(event) {
    event.preventDefault()
    setSaving(true)
    setSaveError('')
    setSaveMessage('')
    try {
      await onSaveSettings(settings)
      setSaveMessage('Your settings have been saved.')
    } catch (saveFailure) {
      setSaveError(saveFailure.message || 'Could not save your settings.')
    } finally {
      setSaving(false)
    }
  }

  async function sendPasswordReset() {
    setSecurityBusy(true)
    setSecurityError('')
    setSecurityMessage('')
    try {
      await onResetPassword()
      setSecurityMessage(`Password reset instructions sent to ${user.email}.`)
    } catch (resetFailure) {
      setSecurityError(resetFailure.message || 'Could not send password reset instructions.')
    } finally {
      setSecurityBusy(false)
    }
  }

  return (
    <section className="settings-page" aria-label="Account settings">
      <header className="settings-header">
        <p className="eyebrow">YOUR ACCOUNT</p>
        <h1>Settings</h1>
        <p>Manage your profile, privacy, and ChatWave preferences.</p>
      </header>

      <div className="settings-layout">
        <nav className="settings-nav" aria-label="Settings sections">
          {sections.map(([id, label]) => (
            <button
              type="button"
              key={id}
              className={section === id ? 'selected' : ''}
              aria-current={section === id ? 'page' : undefined}
              onClick={() => {
                setSection(id)
                setSaveError('')
                setSaveMessage('')
              }}
            >
              {label}
            </button>
          ))}
        </nav>

        <div className="settings-content">
          {section === 'dashboard' && (
            <div className="settings-section">
              <h2>Settings dashboard</h2>
              <p className="settings-description">Your account controls, all in one place.</p>
              <div className="settings-overview">
                {sections.slice(1).map(([id, label]) => (
                  <button type="button" key={id} onClick={() => setSection(id)}>
                    <strong>{label}</strong>
                    <span>View and update</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {section === 'profile' && (
            <div className="settings-section">
              <h2>Edit profile</h2>
              <p className="settings-description">Update how you appear to other ChatWave members.</p>
              <ProfileEditor
                profile={profile}
                onSave={onSaveProfile}
                busy={busy}
                error={error}
              />
            </div>
          )}

          {section === 'privacy' && (
            <form className="settings-section settings-form" onSubmit={saveSettings}>
              <h2>Privacy settings</h2>
              <p className="settings-description">Choose what other members can see.</p>
              <label className="setting-toggle">
                <span>
                  <strong>Show me in People search</strong>
                  <small>Allow signed-in members to find your profile.</small>
                </span>
                <input
                  type="checkbox"
                  checked={settings.privacy.showInSearch}
                  onChange={(event) => updateSetting('privacy', 'showInSearch', event.target.checked)}
                />
              </label>
              <label className="setting-toggle">
                <span>
                  <strong>Read receipts</strong>
                  <small>Share when you have read messages.</small>
                </span>
                <input
                  type="checkbox"
                  checked={settings.privacy.readReceipts}
                  onChange={(event) => updateSetting('privacy', 'readReceipts', event.target.checked)}
                />
              </label>
              <SaveButton saving={saving} />
              <SaveStatus error={saveError} message={saveMessage} />
            </form>
          )}

          {section === 'security' && (
            <div className="settings-section">
              <h2>Account security</h2>
              <p className="settings-description">Your sign-in information and account protection.</p>
              <div className="settings-info-row">
                <span><strong>Email address</strong><small>Used to sign in to ChatWave.</small></span>
                <span>{user.email}</span>
              </div>
              <div className="settings-info-row">
                <span><strong>Password</strong><small>Get a secure link to choose a new password.</small></span>
                <button type="button" onClick={sendPasswordReset} disabled={securityBusy}>
                  {securityBusy ? 'Sending...' : 'Reset password'}
                </button>
              </div>
              <SaveStatus error={securityError} message={securityMessage} />
            </div>
          )}

          {section === 'chat' && (
            <form className="settings-section settings-form" onSubmit={saveSettings}>
              <h2>Chat settings</h2>
              <p className="settings-description">Adjust how messages work in your chats.</p>
              <label className="setting-toggle">
                <span>
                  <strong>Enter to send</strong>
                  <small>Use Enter to send a message instead of creating a new line.</small>
                </span>
                <input
                  type="checkbox"
                  checked={settings.chat.enterToSend}
                  onChange={(event) => updateSetting('chat', 'enterToSend', event.target.checked)}
                />
              </label>
              <label className="setting-toggle">
                <span>
                  <strong>Compact conversations</strong>
                  <small>Use a more compact layout in your chat list and messages.</small>
                </span>
                <input
                  type="checkbox"
                  checked={settings.chat.compactMode}
                  onChange={(event) => updateSetting('chat', 'compactMode', event.target.checked)}
                />
              </label>
              <SaveButton saving={saving} />
              <SaveStatus error={saveError} message={saveMessage} />
            </form>
          )}

          {section === 'notifications' && (
            <form className="settings-section settings-form" onSubmit={saveSettings}>
              <h2>Notifications</h2>
              <p className="settings-description">Choose which ChatWave notifications you want enabled.</p>
              <label className="setting-toggle">
                <span>
                  <strong>Desktop message notifications</strong>
                  <small>Notify you about messages in the open chat when ChatWave is in the background.</small>
                </span>
                <input
                  type="checkbox"
                  checked={settings.notifications.messages}
                  onChange={(event) => void enableMessageNotifications(event.target.checked)}
                />
              </label>
              <SaveButton saving={saving} />
              <SaveStatus error={saveError} message={saveMessage} />
            </form>
          )}

          {section === 'help' && (
            <div className="settings-section">
              <h2>Storage and Help</h2>
              <p className="settings-description">Your account data and ways to get help.</p>
              <div className="settings-info-row">
                <span><strong>Message history</strong><small>Your conversations are stored in your ChatWave account.</small></span>
                <span>Latest 200 messages load per chat</span>
              </div>
              <div className="settings-info-row">
                <span><strong>Profile photos</strong><small>Images can be up to 5 MB.</small></span>
                <span>ChatWave storage</span>
              </div>
              <div className="settings-info-row">
                <span><strong>Need help?</strong><small>Ask your ChatWave administrator for support.</small></span>
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  )
}

function SaveButton({ saving }) {
  return (
    <button className="settings-save-button" type="submit" disabled={saving}>
      {saving ? 'Saving...' : 'Save changes'}
    </button>
  )
}

function SaveStatus({ error, message }) {
  return (
    <>
      {error && <p className="settings-error" role="alert">{error}</p>}
      {message && <p className="settings-success" role="status">{message}</p>}
    </>
  )
}

export default SettingsDashboard
