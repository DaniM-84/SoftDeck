/** SoftDeck brand mark: four glass keys with one active key. */
export function Logo({ size = 38 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 1024 1024" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id="sdBg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#0a1030" />
          <stop offset="0.55" stopColor="#080a20" />
          <stop offset="1" stopColor="#150a36" />
        </linearGradient>
        <radialGradient id="sdGlowA" cx="0.22" cy="0.18" r="0.62">
          <stop offset="0" stopColor="#4f7dff" stopOpacity="0.7" />
          <stop offset="1" stopColor="#4f7dff" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="sdGlowB" cx="0.82" cy="0.84" r="0.62">
          <stop offset="0" stopColor="#b56bff" stopOpacity="0.68" />
          <stop offset="1" stopColor="#b56bff" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="sdHot" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#59c2ff" />
          <stop offset="0.5" stopColor="#6e8bff" />
          <stop offset="1" stopColor="#b56bff" />
        </linearGradient>
      </defs>
      <rect width="1024" height="1024" rx="228" fill="url(#sdBg)" />
      <rect width="1024" height="1024" rx="228" fill="url(#sdGlowA)" />
      <rect width="1024" height="1024" rx="228" fill="url(#sdGlowB)" />
      <rect x="243" y="243" width="236" height="236" rx="64" fill="url(#sdHot)" />
      <rect x="243" y="243" width="236" height="108" rx="64" fill="#ffffff" opacity="0.18" />
      <rect x="545" y="243" width="236" height="236" rx="64" fill="#ffffff" fillOpacity="0.14" stroke="#ffffff" strokeOpacity="0.34" strokeWidth="8" />
      <rect x="243" y="545" width="236" height="236" rx="64" fill="#ffffff" fillOpacity="0.14" stroke="#ffffff" strokeOpacity="0.34" strokeWidth="8" />
      <rect x="545" y="545" width="236" height="236" rx="64" fill="#ffffff" fillOpacity="0.14" stroke="#ffffff" strokeOpacity="0.34" strokeWidth="8" />
      <rect x="14" y="14" width="996" height="996" rx="216" fill="none" stroke="#ffffff" strokeOpacity="0.16" strokeWidth="10" />
    </svg>
  );
}
