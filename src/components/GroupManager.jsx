import { useState } from 'react'
import { searchUsers } from '../services/userService.js'

export default function GroupManager({ currentUser, chat, onAdd, onRemove, onClose }) {
  const [search, setSearch] = useState('')
  const [results, setResults] = useState([])
  const [busyId, setBusyId] = useState('')
  const [error, setError] = useState('')
  const memberIds = new Set(chat.members.map((member) => member.uid))

  async function handleSearch(event) {
    event.preventDefault()
    setError('')
    try {
      setResults(await searchUsers(search.trim(), currentUser.uid))
    } catch (err) {
      setError(err.message || 'Could not search for members.')
    }
  }

  async function performMemberAction(member, action) {
    setBusyId(member.uid)
    setError('')
    try {
      await action(chat.id, member)
    } catch (err) {
      setError(err.message || 'Could not update group members.')
    } finally {
      setBusyId('')
    }
  }

  return (
    <div className="modal-backdrop" role="presentation" onMouseDown={(event) => {
      if (event.target === event.currentTarget) onClose()
    }}>
      <section className="group-manager" role="dialog" aria-modal="true" aria-labelledby="group-manager-title">
        <header>
          <div>
            <p className="eyebrow">GROUP CHAT</p>
            <h2 id="group-manager-title">Manage members</h2>
          </div>
          <button type="button" className="icon-button" onClick={onClose} aria-label="Close member manager">×</button>
        </header>

        <div className="group-member-list">
          {chat.members.map((member) => (
            <article key={member.uid} className="group-member">
              {member.photoURL
                ? <img src={member.photoURL} alt="" />
                : <span className="person-avatar">{member.name.charAt(0).toUpperCase() || '?'}</span>}
              <div>
                <strong>{member.name}</strong>
                <p>{member.uid === currentUser.uid ? 'You' : member.email}</p>
              </div>
              <button
                type="button"
                disabled={Boolean(busyId)}
                onClick={() => performMemberAction(member, onRemove)}
              >
                {busyId === member.uid
                  ? member.uid === currentUser.uid ? 'Leaving...' : 'Removing...'
                  : member.uid === currentUser.uid ? 'Leave' : 'Remove'}
              </button>
            </article>
          ))}
        </div>

        <form className="group-member-search" onSubmit={handleSearch}>
          <label htmlFor="group-member-search">Add a member</label>
          <div>
            <input
              id="group-member-search"
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search by name or email"
            />
            <button type="submit">Search</button>
          </div>
        </form>

        {error && <p role="alert" className="profile-error">{error}</p>}
        <div className="group-search-results">
          {results.filter((person) => !memberIds.has(person.uid)).map((person) => (
            <article key={person.uid} className="group-member">
              {person.photoURL
                ? <img src={person.photoURL} alt="" />
                : <span className="person-avatar">{person.name.charAt(0).toUpperCase() || '?'}</span>}
              <div>
                <strong>{person.name}</strong>
                <p>{person.email}</p>
              </div>
              <button
                type="button"
                disabled={Boolean(busyId)}
                onClick={() => performMemberAction(person, onAdd)}
              >
                {busyId === person.uid ? 'Adding...' : 'Add'}
              </button>
            </article>
          ))}
        </div>
      </section>
    </div>
  )
}
