import { useEffect, useState } from 'react'

export default function ProfileEditor({ profile, onSave, busy, error }) {
  const [name, setName] = useState(profile.name || '')
  const [about, setAbout] = useState(profile.about || '')
  const [photoFile, setPhotoFile] = useState(null)
  const [photoPreview, setPhotoPreview] = useState('')

  useEffect(() => {
    return () => {
      if (photoPreview) URL.revokeObjectURL(photoPreview)
    }
  }, [photoPreview])

  function handlePhotoChange(event) {
    const selectedFile = event.target.files?.[0]
    if (!selectedFile) return

    if (!selectedFile.type.startsWith('image/')) {
      event.target.setCustomValidity('Choose an image file.')
      event.target.reportValidity()
      event.target.setCustomValidity('')
      return
    }
    if (selectedFile.size > 5 * 1024 * 1024) {
      event.target.setCustomValidity('Choose an image smaller than 5 MB.')
      event.target.reportValidity()
      event.target.setCustomValidity('')
      return
    }

    setPhotoFile(selectedFile)
    setPhotoPreview(URL.createObjectURL(selectedFile))
  }

  async function handleSubmit(event) {
    event.preventDefault()
    const saved = await onSave({ name: name.trim(), about: about.trim(), photoFile })
    if (saved) {
      setPhotoFile(null)
      setPhotoPreview('')
    }
  }

  const avatar = photoPreview || profile.photoURL

  return (
    <section className="profile-page">
      <header>
        <p className="eyebrow">YOUR ACCOUNT</p>
        <h1>Your profile</h1>
        <p>Update how you appear to other ChatWave members.</p>
      </header>

      <form className="profile-form" onSubmit={handleSubmit}>
        <label className="profile-photo-picker">
          {avatar
            ? <img src={avatar} alt="" />
            : <span>{name.trim().charAt(0).toUpperCase() || '?'}</span>}
          <span>Change photo</span>
          <input type="file" accept="image/*" onChange={handlePhotoChange} />
        </label>

        <label>
          <span>Name</span>
          <input
            autoComplete="name"
            maxLength={80}
            minLength={1}
            required
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
        </label>

        <label>
          <span>About</span>
          <textarea
            maxLength={200}
            rows={4}
            value={about}
            onChange={(event) => setAbout(event.target.value)}
            placeholder="A little about you"
          />
        </label>

        <p className="profile-email">{profile.email}</p>
        {error && <p role="alert" className="profile-error">{error}</p>}
        <button type="submit" disabled={busy || !name.trim()}>
          {busy ? 'Saving...' : 'Save profile'}
        </button>
      </form>
    </section>
  )
}
