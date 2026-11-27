
import { useState } from 'react'
import { searchUsers } from '../services/userService'

export default function People({ currentUser, onStartChat, onCreateGroup }) {
  const [search, setSearch] = useState('')
  const [users, setUsers] = useState([])
  const [loading, setLoading] = useState(false)
  const [startingChatId, setStartingChatId] = useState('')
  const [selectedGroupMembers, setSelectedGroupMembers] = useState([])
  const [groupName, setGroupName] = useState('')
  const [error, setError] = useState('')

  async function handleSearch(event) {
    event.preventDefault()

    if (!search.trim()) {
      setUsers([])
      return
    }

    setLoading(true)
    setError('')

    try {
      setUsers(await searchUsers(search.trim(), currentUser.uid))
    } catch (err) {
      setError(err.message || 'Could not search users.')
    } finally {
      setLoading(false)
    }
  }

  function toggleGroupMember(person) {
    setSelectedGroupMembers((members) => members.some((member) => member.uid === person.uid)
      ? members.filter((member) => member.uid !== person.uid)
      : [...members, person])
  }

  async function handleCreateGroup() {
    setStartingChatId('group')
    setError('')
    try {
      await onCreateGroup(selectedGroupMembers, groupName.trim())
      setSelectedGroupMembers([])
      setGroupName('')
    } catch (err) {
      setError(err.message || 'Could not create this group.')
    } finally {
      setStartingChatId('')
    }
  }

  return (
    <section className="people-page">
      <h1>Find People</h1>
      <p>Search by name or email to message someone, or select two or more people to create a group.</p>

      <form onSubmit={handleSearch}>
        <input
          type="search"
          placeholder="Search by name or email..."
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />
        <button type="submit" disabled={loading}>
          {loading ? 'Searching...' : 'Search'}
        </button>
      </form>

      {error && <p role="alert">{error}</p>}

      <div className="people-list">
        {selectedGroupMembers.length > 0 && (
          <div className="group-create-panel">
            <label>
              Group name
              <input
                maxLength={80}
                value={groupName}
                onChange={(event) => setGroupName(event.target.value)}
                placeholder="Name your group"
              />
            </label>
            <p>{selectedGroupMembers.length} member{selectedGroupMembers.length === 1 ? '' : 's'} selected. Select at least 2 people to create a group.</p>
            <button
              type="button"
              disabled={Boolean(startingChatId) || selectedGroupMembers.length < 2 || !groupName.trim()}
              onClick={handleCreateGroup}
            >
              {startingChatId === 'group' ? 'Creating group...' : 'Create group'}
            </button>
          </div>
        )}
        {users.map((person) => (
          <article key={person.uid} className="person-card">
            {person.photoURL
              ? <img className="person-avatar" src={person.photoURL} alt="" />
              : <div className="person-avatar">{person.name?.charAt(0).toUpperCase() || '?'}</div>}

            <div>
              <h3>{person.name}</h3>
              <p>{person.email}</p>
              {person.about && <p className="person-about">{person.about}</p>}
            </div>
            <label className="group-select">
              <input
                type="checkbox"
                checked={selectedGroupMembers.some((member) => member.uid === person.uid)}
                onChange={() => toggleGroupMember(person)}
                aria-label={`Select ${person.name} for a group`}
              />
              <span>Group</span>
            </label>
            <button
              type="button"
              disabled={Boolean(startingChatId)}
              onClick={async () => {
                setStartingChatId(person.uid)
                setError('')
                try {
                  await onStartChat(person)
                } catch (err) {
                  setError(err.message || 'Could not start this conversation.')
                } finally {
                  setStartingChatId('')
                }
              }}
            >
              {startingChatId === person.uid ? 'Opening...' : 'Message'}
            </button>
          </article>
        ))}

        {!loading && search.trim() && users.length === 0 && !error && (
          <p>No users found.</p>
        )}
      </div>
    </section>
  )
}


