export function Logo({ size = 28 }: { size?: number }) {
  return (
    <span class="brandLogo">
      <svg
        width={size}
        height={size}
        viewBox="0 0 64 64"
        fill="none"
        aria-hidden="true"
      >
        <defs>
          <linearGradient
            id="moi-lg"
            x1="8"
            y1="8"
            x2="56"
            y2="56"
            gradientUnits="userSpaceOnUse"
          >
            <stop offset="0%" stop-color="#f59e0b" />
            <stop offset="100%" stop-color="#ea580c" />
          </linearGradient>
        </defs>
        <rect x="6" y="10" width="52" height="44" rx="12" fill="url(#moi-lg)" />
        <rect
          x="13"
          y="17"
          width="38"
          height="30"
          rx="7"
          fill="#0f172a"
          fill-opacity="0.92"
        />
        <circle cx="32" cy="32" r="8.5" stroke="#fbbf24" stroke-width="3" />
        <circle cx="32" cy="32" r="3" fill="#fff" />
        <circle cx="44" cy="23" r="2.2" fill="#fbbf24" />
      </svg>
      <span class="brandName">MoiAlbum</span>
    </span>
  );
}
