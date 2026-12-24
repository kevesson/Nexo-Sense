import { useState } from 'react'
import { loadSettings } from './settings'

const EMOJIS = ['🎉', '🧠', '✨', '🌟', '💪', '🥳', '🚀', '👏']

/** Uma chuva curta de emojis, uma vez só. Sem animações, ficam só os emojis parados. */
export function Celebration() {
  const [drops] = useState(() =>
    Array.from({ length: 28 }, (_, i) => ({
      emoji: EMOJIS[i % EMOJIS.length],
      left: `${Math.random() * 96}%`,
      animationDelay: `${Math.random() * 1.2}s`,
      animationDuration: `${2.4 + Math.random() * 1.6}s`,
      fontSize: `${1.25 + Math.random() * 1.25}rem`,
    })),
  )
  return (
    <>
      <p className="cheer" aria-hidden="true">
        🎉 🧠 🌟
      </p>
      {loadSettings().animations && (
        <div className="emoji-rain" aria-hidden="true">
          {drops.map(({ emoji, ...style }, i) => (
            <span key={i} style={style}>
              {emoji}
            </span>
          ))}
        </div>
      )}
    </>
  )
}
