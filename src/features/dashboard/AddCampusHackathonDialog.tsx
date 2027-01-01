import { useState } from 'react'
import { Dialog } from '@/components/ui/Dialog'
import { useToast } from '@/components/ui/Toast'
import { todayIn } from '@/lib/dates'
import { useRadarProfileContext, useSubmitCampusHackathon, type RadarMode } from './radarTeamData'

interface AddCampusHackathonDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
}

export function AddCampusHackathonDialog({ open, onOpenChange }: AddCampusHackathonDialogProps) {
  const profileQuery = useRadarProfileContext()
  const submitHackathon = useSubmitCampusHackathon()
  const toast = useToast()

  const defaultCollege = profileQuery.data?.college ?? 'SRM AP'
  const defaultCity = profileQuery.data?.city ?? 'Amaravati'

  const [title, setTitle] = useState('')
  const [organizer, setOrganizer] = useState('')
  const [college, setCollege] = useState(defaultCollege)
  const [city, setCity] = useState(defaultCity)
  const [mode, setMode] = useState<RadarMode>('in-person')
  const [endDate, setEndDate] = useState(todayIn('Asia/Kolkata'))
  const [prizeLabel, setPrizeLabel] = useState('₹25,000')
  const [url, setUrl] = useState('')
  const [tagsText, setTagsText] = useState('React, AI Agents')

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!title.trim() || !organizer.trim()) return

    const tags = tagsText
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean)

    submitHackathon.mutate(
      {
        title: title.trim(),
        organizer: organizer.trim(),
        college: college.trim(),
        city: city.trim(),
        mode,
        end_date: endDate,
        prize_label: prizeLabel.trim() || 'Campus Track',
        url: url.trim() || 'https://unstop.com',
        tags: tags.length > 0 ? tags : ['Campus'],
      },
      {
        onSuccess: () => {
          toast.show('Campus hackathon added to Radar', 'success')
          setTitle('')
          setOrganizer('')
          setUrl('')
          onOpenChange(false)
        },
        onError: (err) => toast.show(err.message, 'error'),
      },
    )
  }

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title="Add Campus Hackathon"
      description="Submit an internal college or club hackathon directly to Hackathon Radar."
    >
      <form onSubmit={handleSubmit} className="space-y-3.5">
        <div>
          <label className="mb-1 block text-xs font-medium text-muted" htmlFor="campus-hack-title">
            Hackathon title
          </label>
          <input
            id="campus-hack-title"
            required
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g. SRM AP AI Sprint 2026"
            className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-text placeholder:text-muted focus:border-primary focus:outline-none"
          />
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-medium text-muted" htmlFor="campus-hack-org">
              Organizer / Club
            </label>
            <input
              id="campus-hack-org"
              required
              type="text"
              value={organizer}
              onChange={(e) => setOrganizer(e.target.value)}
              placeholder="e.g. ACM Student Chapter"
              className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-text placeholder:text-muted focus:border-primary focus:outline-none"
            />
          </div>

          <div>
            <label
              className="mb-1 block text-xs font-medium text-muted"
              htmlFor="campus-hack-college"
            >
              College / Campus
            </label>
            <input
              id="campus-hack-college"
              required
              type="text"
              value={college}
              onChange={(e) => setCollege(e.target.value)}
              placeholder="SRM AP"
              className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-text placeholder:text-muted focus:border-primary focus:outline-none"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div>
            <label className="mb-1 block text-xs font-medium text-muted" htmlFor="campus-hack-mode">
              Mode
            </label>
            <select
              id="campus-hack-mode"
              value={mode}
              onChange={(e) => setMode(e.target.value as RadarMode)}
              className="w-full rounded-lg border border-border bg-surface px-2.5 py-2 text-sm text-text focus:border-primary focus:outline-none"
            >
              <option value="in-person">In-person</option>
              <option value="hybrid">Hybrid</option>
              <option value="online">Online</option>
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-muted" htmlFor="campus-hack-city">
              City
            </label>
            <input
              id="campus-hack-city"
              type="text"
              value={city}
              onChange={(e) => setCity(e.target.value)}
              placeholder="Amaravati"
              className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-text placeholder:text-muted focus:border-primary focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-muted" htmlFor="campus-hack-end">
              Closing date
            </label>
            <input
              id="campus-hack-end"
              required
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="w-full rounded-lg border border-border bg-surface px-2.5 py-2 text-sm text-text focus:border-primary focus:outline-none"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label
              className="mb-1 block text-xs font-medium text-muted"
              htmlFor="campus-hack-prize"
            >
              Prize pool
            </label>
            <input
              id="campus-hack-prize"
              type="text"
              value={prizeLabel}
              onChange={(e) => setPrizeLabel(e.target.value)}
              placeholder="₹25,000"
              className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-text placeholder:text-muted focus:border-primary focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-muted" htmlFor="campus-hack-tags">
              Tags (comma separated)
            </label>
            <input
              id="campus-hack-tags"
              type="text"
              value={tagsText}
              onChange={(e) => setTagsText(e.target.value)}
              placeholder="React, AI Agents"
              className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-text placeholder:text-muted focus:border-primary focus:outline-none"
            />
          </div>
        </div>

        <div>
          <label className="mb-1 block text-xs font-medium text-muted" htmlFor="campus-hack-url">
            Registration link (optional)
          </label>
          <input
            id="campus-hack-url"
            type="url"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder="https://unstop.com/..."
            className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-text placeholder:text-muted focus:border-primary focus:outline-none"
          />
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={() => onOpenChange(false)}
            className="rounded-lg border border-border px-3.5 py-2 text-xs font-semibold text-muted hover:text-text cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={submitHackathon.isPending || !title.trim() || !organizer.trim()}
            className="rounded-lg bg-primary px-4 py-2 text-xs font-semibold text-on-primary hover:opacity-90 disabled:opacity-50 cursor-pointer"
          >
            {submitHackathon.isPending ? 'Adding...' : 'Add Hackathon'}
          </button>
        </div>
      </form>
    </Dialog>
  )
}
