import { loadSettings } from './settings'

export function SyncIcon({ spinning }: { spinning: boolean }) {
  return (
    <svg
      className={spinning && loadSettings().animations ? 'icon spinning' : 'icon'}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M20 11a8 8 0 0 0-14.3-4L3 10M3 4v6h6M4 13a8 8 0 0 0 14.3 4L21 14M21 20v-6h-6" />
    </svg>
  )
}
