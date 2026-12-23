type Mood = 'happy' | 'panic' | 'asleep'

const INK = '#2b1538'
const FEATHERS = ['#7b3fb5', '#f0427a', '#e8362a', '#ff8a1f', '#ffc928', '#ff8a1f', '#e8362a', '#f0427a', '#7b3fb5']

/** The mascot, and the source of the app icon (public/icon.svg is this drawing on a turquoise square). */
export function Turkey({ mood = 'happy', className = '' }: { mood?: Mood; className?: string }) {
  const wing = mood === 'panic' ? 1 : 0
  return (
    <svg className={`turkey ${mood} ${className}`} viewBox="0 0 200 200" aria-hidden="true" stroke={INK} strokeWidth="5" strokeLinejoin="round" strokeLinecap="round">
      <g className="tail">
        {FEATHERS.map((c, i) => (
          <g key={i} transform={`rotate(${(i - 4) * 21} 100 116)`}>
            <path d="M100 116C80 80 74 48 84 30Q100 10 116 30C126 48 120 80 100 116Z" fill={c} />
            <ellipse cx="100" cy="38" rx="6" ry="9" fill="#fff" fillOpacity=".55" stroke="none" />
          </g>
        ))}
      </g>
      <path d="M84 172v14m-10 4 10-4 9 4M116 172v14m-9 4 9-4 10 4" fill="none" stroke="#ff8a1f" strokeWidth="6" />
      <ellipse cx="100" cy="134" rx="47" ry="43" fill="#a65a2e" />
      <g className="wings" fill="#83421d">
        <path d={wing ? 'M58 128C36 118 24 98 26 84C42 88 60 98 68 114Z' : 'M57 118C38 126 36 148 46 162C58 158 66 142 66 126Z'} />
        <path d={wing ? 'M142 128C164 118 176 98 174 84C158 88 140 98 132 114Z' : 'M143 118C162 126 164 148 154 162C142 158 134 142 134 126Z'} />
      </g>
      <circle cx="100" cy="144" r="28" fill="#fff" />
      <path d="M100 122v3M100 163v3M78 144h3M119 144h3" strokeWidth="4" />
      <path d="M100 144v-13M100 144l10 6" stroke="#e8362a" strokeWidth="5" />
      <circle cx="100" cy="83" r="29" fill="#c97a42" />
      <path d="M92 100C88 116 94 122 100 122C107 122 111 114 107 100Z" fill="#e8362a" strokeWidth="4" />
      {mood === 'asleep' ? (
        <path d="M80 80q8 7 16 0M104 80q8 7 16 0" fill="none" />
      ) : (
        <>
          <circle cx="88" cy="78" r="11" fill="#fff" strokeWidth="4" />
          <circle cx="112" cy="78" r="11" fill="#fff" strokeWidth="4" />
          <circle cx={mood === 'panic' ? 88 : 91} cy={mood === 'panic' ? 78 : 80} r={mood === 'panic' ? 3 : 5} fill={INK} stroke="none" />
          <circle cx={mood === 'panic' ? 112 : 109} cy={mood === 'panic' ? 78 : 80} r={mood === 'panic' ? 3 : 5} fill={INK} stroke="none" />
        </>
      )}
      {mood === 'panic'
        ? <><path d="M88 93Q100 84 112 93L100 98Z" fill="#ffc928" strokeWidth="4" /><path d="M90 98Q100 102 110 98L100 113Z" fill="#ff8a1f" strokeWidth="4" /></>
        : <path d="M87 92Q100 84 113 92L100 107Z" fill="#ffc928" strokeWidth="4" />}
      <path d="M78 60C62 56 62 34 80 34C84 18 116 18 120 34C138 34 138 56 122 60V67Q100 60 78 67Z" fill="#fff" />
      <path d="M90 46v8M110 46v8" strokeWidth="3" />
    </svg>
  )
}
