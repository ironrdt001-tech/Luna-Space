import { useState, type FormEvent } from 'react'
import { Button } from '@/components/ui/Button'
import { Alert, Card } from '@/components/ui/Card'
import { TextField } from '@/components/ui/Field'
import { useToast } from '@/components/ui/Toast'
import { useUpdateProfile, type Profile } from './hooks'
import { parseDevpost, parseLinkedin, parseWebsite, type LinkResult } from './links'

/** Bio and links shown on your profile card (ADR 0021). Mount with a key per profile. */
export function AboutYouCard({ profile }: { profile: Profile }) {
  const update = useUpdateProfile()
  const toast = useToast()
  const initialBio = profile.bio ?? ''
  const initialLinkedin = profile.linkedin_url ?? ''
  const initialWebsite = profile.website_url ?? ''
  const initialDevpost = profile.devpost_username ?? ''
  const initialSkills = Array.isArray(profile.skills) ? profile.skills.join(', ') : ''

  const [bio, setBio] = useState(initialBio)
  const [linkedin, setLinkedin] = useState(initialLinkedin)
  const [website, setWebsite] = useState(initialWebsite)
  const [devpost, setDevpost] = useState(initialDevpost)
  const [skills, setSkills] = useState(initialSkills)
  const [errors, setErrors] = useState<Record<string, string>>({})

  const hasChanges =
    bio !== initialBio ||
    linkedin !== initialLinkedin ||
    website !== initialWebsite ||
    devpost !== initialDevpost ||
    skills !== initialSkills

  const submit = (e: FormEvent) => {
    e.preventDefault()
    const parsed: Record<string, LinkResult> = {
      linkedin: parseLinkedin(linkedin),
      website: parseWebsite(website),
      devpost: parseDevpost(devpost),
    }
    const errs: Record<string, string> = {}
    for (const [k, r] of Object.entries(parsed)) if (!r.ok) errs[k] = r.error
    setErrors(errs)
    if (Object.keys(errs).length) return
    const val = (k: string) => (parsed[k] as { ok: true; value: string | null }).value
    update.mutate(
      {
        bio: bio.trim() || null,
        linkedin_url: val('linkedin'),
        website_url: val('website'),
        devpost_username: val('devpost'),
        skills: [
          ...new Set(
            skills
              .split(',')
              .map((x) => x.trim().toLowerCase().slice(0, 30))
              .filter(Boolean),
          ),
        ].slice(0, 12),
      },
      {
        onSuccess: () => {
          if (val('linkedin')) setLinkedin(val('linkedin')!)
          if (val('website')) setWebsite(val('website')!)
          if (val('devpost')) setDevpost(val('devpost')!)
          toast.show('Profile updated', 'success')
        },
      },
    )
  }

  return (
    <Card>
      <form onSubmit={submit} noValidate>
        <div>
          <h2 className="text-h3 font-semibold text-text">About you</h2>
          <p className="mt-1 text-body-sm text-muted">
            People in your workspaces see this when they open your profile.
          </p>
        </div>

        <div className="mt-6 flex flex-col gap-5">
          <div>
            <label htmlFor="bio" className="mb-2 block text-body-sm font-medium text-muted">
              Bio
            </label>
            <textarea
              id="bio"
              value={bio}
              maxLength={280}
              rows={3}
              onChange={(e) => setBio(e.target.value)}
              placeholder="Final-year CS student · loves robotics and hackathons"
              className="w-full min-h-[96px] resize-y rounded-xl border border-border bg-surface px-3 py-2 text-body text-text placeholder:text-muted transition-colors outline-none hover:border-border-hover focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/20"
            />
            <p className="mt-1.5 text-right text-caption text-muted">{bio.length}/280</p>
          </div>
          <TextField
            label="Skills"
            placeholder="react, ui design, ml, robotics"
            value={skills}
            onChange={(e) => setSkills(e.target.value)}
          />
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-3 sm:gap-4">
            <TextField
              label="Devpost Profile"
              placeholder="username or devpost.com/…"
              value={devpost}
              error={errors.devpost}
              onChange={(e) => setDevpost(e.target.value)}
            />
            <TextField
              label="LinkedIn"
              placeholder="linkedin.com/in/…"
              value={linkedin}
              error={errors.linkedin}
              onChange={(e) => setLinkedin(e.target.value)}
            />
            <TextField
              label="Personal Website"
              placeholder="yourname.dev"
              value={website}
              error={errors.website}
              onChange={(e) => setWebsite(e.target.value)}
            />
          </div>
        </div>

        {update.error ? (
          <Alert tone="danger" className="mt-5">
            {update.error.message}
          </Alert>
        ) : null}

        <div className="mt-6 flex justify-start">
          <Button type="submit" disabled={!hasChanges} loading={update.isPending}>
            Save
          </Button>
        </div>
      </form>
    </Card>
  )
}
