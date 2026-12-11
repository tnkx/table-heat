// Festive decorations: string lights, a tree with presents, falling snow.
// Pure SVG/CSS, no images to load.

export function Lights() {
  const colors = ["red", "gold", "green", "blue"];
  return (
    <div className="lights" aria-hidden>
      <svg className="wire" viewBox="0 0 1000 40" preserveAspectRatio="none">
        <path d="M0 8 Q 62 34 125 8 T 250 8 T 375 8 T 500 8 T 625 8 T 750 8 T 875 8 T 1000 8" />
      </svg>
      {Array.from({ length: 16 }, (_, i) => (
        <span key={i} className={`bulb ${colors[i % 4]}`} style={{ left: `${3 + i * 6.25}%`, animationDelay: `${(i % 5) * 0.35}s` }} />
      ))}
    </div>
  );
}

export function Snow() {
  return (
    <div className="snow" aria-hidden>
      {Array.from({ length: 28 }, (_, i) => (
        <i
          key={i}
          style={{
            left: `${(i * 37) % 100}%`,
            animationDelay: `${(i * 0.7) % 9}s`,
            animationDuration: `${8 + (i % 5) * 2}s`,
            fontSize: `${10 + (i % 4) * 5}px`,
          }}
        >
          ❄
        </i>
      ))}
    </div>
  );
}

export function Tree({ className = "" }: { className?: string }) {
  const baubles = [
    [100, 70, "#e3342f"], [82, 102, "#f6b93b"], [120, 96, "#3b82f6"],
    [70, 140, "#e3342f"], [104, 134, "#f6b93b"], [136, 146, "#e3342f"],
    [56, 190, "#3b82f6"], [92, 182, "#e3342f"], [128, 196, "#f6b93b"], [156, 186, "#3b82f6"],
  ] as const;
  return (
    <svg className={`tree ${className}`} viewBox="0 0 220 300" role="img" aria-label="Christmas tree with presents">
      <rect x="98" y="236" width="24" height="26" rx="3" fill="#8a5a36" />
      <polygon points="110,30 62,104 86,104 44,166 76,166 28,240 192,240 144,166 176,166 134,104 158,104" fill="#1f7a46" />
      <polygon points="110,30 86,72 134,72" fill="#2a9459" />
      <path d="M70 120 Q110 140 150 116 M54 182 Q110 206 168 178" stroke="#f6d77a" strokeWidth="3" fill="none" strokeDasharray="2 6" strokeLinecap="round" />
      {baubles.map(([x, y, c], i) => (
        <circle key={i} cx={x} cy={y} r="7" fill={c} className="bauble" style={{ animationDelay: `${i * 0.3}s` }} />
      ))}
      <polygon className="star" points="110,6 116,22 133,22 119,32 124,48 110,38 96,48 101,32 87,22 104,22" fill="#f6b93b" />
      {/* presents */}
      <g>
        <rect x="24" y="248" width="52" height="40" rx="4" fill="#e3342f" />
        <rect x="46" y="248" width="8" height="40" fill="#f6d77a" />
        <rect x="24" y="262" width="52" height="7" fill="#f6d77a" />
        <rect x="146" y="256" width="46" height="32" rx="4" fill="#3b82f6" />
        <rect x="165" y="256" width="8" height="32" fill="#fff" />
        <rect x="84" y="262" width="40" height="26" rx="4" fill="#1f7a46" />
        <rect x="100" y="262" width="7" height="26" fill="#e3342f" />
      </g>
    </svg>
  );
}

/** A wrapped-gift lid for locked content. */
export function Bow() {
  return (
    <svg className="bow" viewBox="0 0 80 44" aria-hidden>
      <ellipse cx="22" cy="22" rx="20" ry="13" fill="#f6b93b" transform="rotate(-18 22 22)" />
      <ellipse cx="58" cy="22" rx="20" ry="13" fill="#f6b93b" transform="rotate(18 58 22)" />
      <circle cx="40" cy="26" r="9" fill="#e0a21f" />
    </svg>
  );
}
