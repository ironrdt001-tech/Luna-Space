import { zodResolver } from '@hookform/resolvers/zod'
import { useState, useRef } from 'react'
import { Controller, useForm } from 'react-hook-form'
import { z } from 'zod'
import { Check, Pencil, Trash2, Upload } from 'lucide-react'
import { useAuth } from '@/features/auth'
import { SettingsPageLayout } from '@/components/patterns/SettingsPageLayout'
import { Avatar } from '@/components/ui/Avatar'
import { AvatarCropModal } from '@/components/ui/AvatarCropModal'
import { Button } from '@/components/ui/Button'
import { Alert, Card } from '@/components/ui/Card'
import { SelectField, TextField } from '@/components/ui/Field'
import { PageSpinner, Spinner } from '@/components/ui/Spinner'
import { StaggeredDropdown } from '@/components/ui/StaggeredDropdown'
import { Switch } from '@/components/ui/Switch'
import { useToast } from '@/components/ui/Toast'
import { useCompletionSounds } from '@/lib/celebrate'
import {
  applyPalette,
  readPalette,
  readThemePreference,
  savePalette,
  type Palette,
} from '@/lib/theme'
import { deviceTimeZone, timeZoneOptions } from '@/lib/timezones'
import { AboutYouCard } from './AboutYouCard'
import { useMyProfile, useUpdateProfile } from './hooks'
import { parseGithub } from './links'
import { StatusBubble } from './StatusBubble'
import { StatusEditor } from './StatusEditor'
import { computeStatusExpiry, resolveActiveStatus } from './status'

const schema = z.object({
  displayName: z.string().trim().min(1, 'Enter your name').max(60),
  handle: z
    .string()
    .trim()
    .refine(
      (v) => {
        if (!v) return true
        return parseGithub(v).ok
      },
      { message: 'Enter a valid handle, like your_name' },
    )
    .optional(),
  timezone: z.string().min(1),
})

interface PaletteOption {
  id: Palette
  label: string
  darkColor: string
  lightColor: string
}

const PALETTES: PaletteOption[] = [
  { id: 'gold', label: 'Gold', darkColor: '#f0a834', lightColor: '#b45309' },
  { id: 'rose-moon', label: 'Rose', darkColor: '#f472b6', lightColor: '#be185d' },
  { id: 'lunar-red', label: 'Red', darkColor: '#f43f5e', lightColor: '#be123c' },
  { id: 'blue-moon', label: 'Blue', darkColor: '#0a84ff', lightColor: '#0066cc' },
]

export function ProfileSettingsPage() {
  const { user } = useAuth()
  const profile = useMyProfile()
  const update = useUpdateProfile()
  const toast = useToast()
  const theme = readThemePreference()
  const { enabled: completionSounds, setSounds: setCompletionSounds } = useCompletionSounds(
    user?.id,
  )
  const [palette, setPalette] = useState<Palette>(readPalette)
  const localTz = deviceTimeZone()

  const isLightTheme =
    theme === 'light' ||
    (theme === 'system' &&
      typeof window !== 'undefined' &&
      Boolean(window.matchMedia?.('(prefers-color-scheme: light)').matches))
  const selectedPalette = PALETTES.find((p) => p.id === palette) ?? PALETTES[3]!

  const fileInputRef = useRef<HTMLInputElement>(null)
  const usernameInputRef = useRef<HTMLInputElement>(null)
  const [cropModalOpen, setCropModalOpen] = useState(false)
  const [cropImageSrc, setCropImageSrc] = useState<string | null>(null)
  const [fileError, setFileError] = useState<string | null>(null)
  const [isUploadingPhoto, setIsUploadingPhoto] = useState(false)
  const [statusEditorOpen, setStatusEditorOpen] = useState(false)

  const defaultDisplayName = profile.data?.display_name || user?.email?.split('@')[0] || ''

  const form = useForm<z.infer<typeof schema>>({
    resolver: zodResolver(schema),
    values: profile.data
      ? {
          displayName: defaultDisplayName,
          handle: profile.data.github_username ?? '',
          timezone:
            profile.data.timezone && profile.data.timezone !== 'UTC'
              ? profile.data.timezone
              : localTz,
        }
      : undefined,
  })

  const watched = form.watch()
  const initialHandle = profile.data?.github_username ?? ''
  const normalizedWatchedHandle = (watched.handle ?? '').trim().replace(/^@/, '')
  const savedTz =
    profile.data?.timezone && profile.data.timezone !== 'UTC' ? profile.data.timezone : localTz
  const hasProfileChanges =
    (watched.displayName ?? '').trim() !== defaultDisplayName.trim() ||
    normalizedWatchedHandle !== initialHandle ||
    (watched.timezone ?? savedTz) !== savedTz

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    e.target.value = ''
    setFileError(null)

    const validTypes = ['image/png', 'image/jpeg', 'image/webp', 'image/gif']
    if (!validTypes.includes(file.type)) {
      setFileError("That file isn't an image. Please choose a PNG, JPEG, WebP, or GIF.")
      return
    }

    const isGif = file.type === 'image/gif'
    const maxSize = isGif ? 8 * 1024 * 1024 : 5 * 1024 * 1024
    if (file.size > maxSize) {
      setFileError(isGif ? 'GIF is too large, max 8MB.' : 'Image is too large, max 5MB.')
      return
    }

    if (isGif) {
      // GIFs: preserve animation frames by reading original file directly without canvas redraw
      setIsUploadingPhoto(true)
      const reader = new FileReader()
      reader.onload = () => {
        const result = reader.result as string
        update.mutate(
          { avatar_path: result },
          {
            onSuccess: () => {
              setIsUploadingPhoto(false)
              toast.show('Profile photo updated', 'success')
            },
            onError: (err) => {
              setIsUploadingPhoto(false)
              toast.show(err.message, 'error')
            },
          },
        )
      }
      reader.onerror = () => {
        setIsUploadingPhoto(false)
        setFileError('Failed to read GIF file.')
      }
      reader.readAsDataURL(file)
    } else {
      // Static images: open circular crop modal
      const reader = new FileReader()
      reader.onload = () => {
        setCropImageSrc(reader.result as string)
        setCropModalOpen(true)
      }
      reader.onerror = () => {
        setFileError('Failed to read image file.')
      }
      reader.readAsDataURL(file)
    }
  }

  const handleCropComplete = (croppedDataUrl: string) => {
    setCropModalOpen(false)
    setCropImageSrc(null)
    setIsUploadingPhoto(true)
    update.mutate(
      { avatar_path: croppedDataUrl },
      {
        onSuccess: () => {
          setIsUploadingPhoto(false)
          toast.show('Profile photo updated', 'success')
        },
        onError: (err) => {
          setIsUploadingPhoto(false)
          toast.show(err.message, 'error')
        },
      },
    )
  }

  const handleRemovePhoto = () => {
    setIsUploadingPhoto(true)
    update.mutate(
      { avatar_path: null },
      {
        onSuccess: () => {
          setIsUploadingPhoto(false)
          toast.show('Profile photo removed', 'success')
        },
        onError: (err) => {
          setIsUploadingPhoto(false)
          toast.show(err.message, 'error')
        },
      },
    )
  }

  if (profile.isPending) return <PageSpinner />
  if (profile.error) return <Alert tone="danger">{profile.error.message}</Alert>

  const activeStatus = resolveActiveStatus(profile.data ?? {})
  const handleRegistration = form.register('handle')
  const shownName = (watched.displayName ?? '').trim() || defaultDisplayName
  const shownHandle = normalizedWatchedHandle || initialHandle

  return (
    <SettingsPageLayout id="profile-title" title="Edit Profile">
      <input
        ref={fileInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/gif"
        aria-label="Upload profile photo"
        className="sr-only"
        onChange={handleFileChange}
        tabIndex={-1}
      />

      {/* Discord-style Identity Header */}
      <div className="flex flex-col items-start">
        <div className="flex items-start gap-4">
          <StaggeredDropdown
            align="left"
            customTrigger={(open, toggle) => (
              <button
                type="button"
                onClick={toggle}
                disabled={isUploadingPhoto}
                aria-expanded={open}
                aria-label="Change photo"
                className="group relative inline-flex shrink-0 rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-bg disabled:opacity-60 cursor-pointer"
              >
                <Avatar
                  src={profile.data?.avatar_path}
                  name={defaultDisplayName}
                  size={88}
                  className="border border-border text-3xl transition-opacity group-hover:opacity-90"
                />
                {isUploadingPhoto ? (
                  <span className="absolute inset-0 flex items-center justify-center rounded-full bg-black/60 backdrop-blur-sm">
                    <Spinner size={24} label="Saving photo..." />
                  </span>
                ) : null}
                <span
                  aria-hidden="true"
                  className="absolute right-0 bottom-0 flex size-7 items-center justify-center rounded-full bg-surface text-text ring-[3px] ring-bg shadow-1 transition-transform duration-150 group-hover:scale-105"
                >
                  <Pencil className="size-3.5" strokeWidth={2} />
                </span>
              </button>
            )}
            options={[
              {
                text: profile.data?.avatar_path ? 'Change photo' : 'Upload photo',
                icon: Upload,
                onClick: () => fileInputRef.current?.click(),
              },
              ...(profile.data?.avatar_path
                ? [
                    {
                      text: 'Remove photo',
                      icon: Trash2,
                      danger: true,
                      onClick: handleRemovePhoto,
                    },
                  ]
                : []),
            ]}
          />

          <div className="relative pt-1" data-status-trigger>
            <StatusBubble
              presence={activeStatus.presence}
              statusText={activeStatus.statusText}
              hasCustomStatus={activeStatus.hasCustomStatus}
              expanded={statusEditorOpen}
              onClick={() => setStatusEditorOpen((prev) => !prev)}
            />
            {statusEditorOpen ? (
              <StatusEditor
                key={`${activeStatus.presence}-${activeStatus.statusText ?? ''}`}
                open={statusEditorOpen}
                initialPresence={activeStatus.presence}
                initialText={activeStatus.statusText ?? ''}
                hasActiveStatus={activeStatus.hasCustomStatus}
                isSaving={update.isPending}
                onClose={() => setStatusEditorOpen(false)}
                onSave={({ presence, statusText, clearAfter }) => {
                  const expiresAt = computeStatusExpiry(clearAfter)
                  update.mutate(
                    {
                      availability: presence,
                      status_text: statusText,
                      status_expires_at: expiresAt,
                    },
                    {
                      onSuccess: () => {
                        setStatusEditorOpen(false)
                        toast.show('Status updated', 'success')
                      },
                    },
                  )
                }}
                onClear={() => {
                  update.mutate(
                    {
                      availability: 'available',
                      status_text: null,
                      status_expires_at: null,
                    },
                    {
                      onSuccess: () => {
                        setStatusEditorOpen(false)
                        toast.show('Status cleared', 'success')
                      },
                    },
                  )
                }}
              />
            ) : null}
          </div>
        </div>

        <div className="mt-4 min-w-0 max-w-full">
          <p className="truncate text-h2 font-semibold text-text">{shownName}</p>
          {shownHandle ? (
            <p className="mt-0.5 truncate text-body-sm text-muted">@{shownHandle}</p>
          ) : (
            <button
              type="button"
              onClick={() => usernameInputRef.current?.focus()}
              className="mt-0.5 rounded text-body-sm text-muted transition-colors hover:text-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary cursor-pointer"
            >
              Add a username
            </button>
          )}
        </div>

        {fileError ? (
          <p className="mt-2 text-caption text-danger" role="alert">
            {fileError}
          </p>
        ) : null}
      </div>

      <Card>
        <form
          noValidate
          onSubmit={form.handleSubmit((v) => {
            const parsedHandle = parseGithub(v.handle ?? '')
            update.mutate(
              {
                display_name: v.displayName,
                github_username: parsedHandle.ok ? parsedHandle.value : null,
                timezone: v.timezone,
              },
              { onSuccess: () => toast.show('Profile updated', 'success') },
            )
          })}
        >
          {update.error ? (
            <Alert tone="danger" className="mb-6">
              {update.error.message}
            </Alert>
          ) : null}

          <div className="flex flex-col gap-5">
            <TextField
              label="Display name"
              error={form.formState.errors.displayName?.message}
              {...form.register('displayName')}
            />
            <TextField
              label="Username"
              prefix="@"
              placeholder="username"
              error={form.formState.errors.handle?.message}
              name={handleRegistration.name}
              onChange={handleRegistration.onChange}
              onBlur={handleRegistration.onBlur}
              ref={(el) => {
                handleRegistration.ref(el)
                usernameInputRef.current = el
              }}
            />
            <Controller
              control={form.control}
              name="timezone"
              render={({ field }) => (
                <SelectField
                  label="Time zone"
                  options={timeZoneOptions(field.value || localTz)}
                  value={field.value}
                  onChange={(e) => field.onChange(e.target.value)}
                />
              )}
            />
          </div>

          <div className="mt-6 flex justify-start">
            <Button type="submit" disabled={!hasProfileChanges} loading={update.isPending}>
              Save
            </Button>
          </div>
        </form>
      </Card>

      {profile.data ? <AboutYouCard key={profile.data.id} profile={profile.data} /> : null}

      <Card className="!p-0 overflow-hidden">
        <div className="px-6 pt-6 pb-4">
          <h2 className="text-h3 font-semibold text-text">Appearance</h2>
        </div>

        {/* Accent color */}
        <div className="flex min-h-[56px] items-center justify-between gap-4 border-t border-hairline px-6 py-2">
          <span className="text-body font-normal text-text">Accent color</span>
          <div className="flex items-center gap-3">
            <span className="text-caption text-muted">{selectedPalette.label}</span>
            <div role="radiogroup" aria-label="Accent color" className="flex items-center gap-3">
              {PALETTES.map((p) => {
                const isSelected = palette === p.id
                const dotColor = isLightTheme ? p.lightColor : p.darkColor
                return (
                  <button
                    key={p.id}
                    type="button"
                    role="radio"
                    aria-checked={isSelected}
                    aria-label={p.label}
                    onClick={() => {
                      if (palette !== p.id) {
                        setPalette(p.id)
                        savePalette(p.id)
                        applyPalette(p.id)
                        toast.show(`Accent changed to ${p.label}`, 'info', {
                          duration: 1600,
                          tag: 'accent',
                        })
                      }
                    }}
                    style={{
                      backgroundColor: dotColor,
                      outline: isSelected ? `2px solid ${dotColor}` : undefined,
                      outlineOffset: isSelected ? '3px' : undefined,
                    }}
                    className="flex size-7 shrink-0 items-center justify-center rounded-full transition-all duration-150 hover:scale-[1.06] focus-visible:ring-2 focus-visible:ring-text focus-visible:ring-offset-[5px] focus-visible:ring-offset-surface cursor-pointer"
                  >
                    {isSelected ? (
                      <Check className="size-2.5 text-white stroke-[3]" aria-hidden />
                    ) : null}
                  </button>
                )
              })}
            </div>
          </div>
        </div>

        {/* Completion sounds */}
        <div className="flex min-h-[56px] items-center justify-between gap-4 border-t border-hairline px-6 py-2">
          <span id="completion-sounds-label" className="text-body font-normal text-text">
            Completion sounds
          </span>
          <Switch
            checked={completionSounds}
            aria-labelledby="completion-sounds-label"
            onCheckedChange={(next) => {
              setCompletionSounds(next)
              toast.show(next ? 'Completion sounds enabled' : 'Completion sounds muted', 'info', {
                duration: 1600,
              })
            }}
          />
        </div>
      </Card>

      <AvatarCropModal
        isOpen={cropModalOpen}
        imageSrc={cropImageSrc}
        onClose={() => {
          setCropModalOpen(false)
          setCropImageSrc(null)
        }}
        onCropComplete={handleCropComplete}
      />
    </SettingsPageLayout>
  )
}
