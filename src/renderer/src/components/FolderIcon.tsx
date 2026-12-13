export function FolderIcon() {
  return (
    <svg
      className="tile-folder-svg"
      viewBox="0 0 48 48"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="folderBack" x1="6" y1="8" x2="42" y2="40" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#F5C451" />
          <stop offset="100%" stopColor="#D99B26" />
        </linearGradient>
        <linearGradient id="folderFront" x1="6" y1="15" x2="42" y2="42" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFD972" />
          <stop offset="100%" stopColor="#E6AC34" />
        </linearGradient>
      </defs>
      <path
        d="M6 13C6 10.7909 7.79086 9 10 9H19.1716C20.2324 9 21.2499 9.42143 22 10.1716L24.5 12.6716C25.2501 13.4217 26.2676 13.8431 27.3284 13.8431H38C40.2091 13.8431 42 15.634 42 17.8431V35C42 37.2091 40.2091 39 38 39H10C7.79086 39 6 37.2091 6 35V13Z"
        fill="url(#folderBack)"
      />
      <rect
        x="6"
        y="15.5"
        width="36"
        height="23.5"
        rx="3.5"
        fill="url(#folderFront)"
      />
      <path
        d="M9.5 16H38.5"
        stroke="rgba(255,255,255,0.45)"
        strokeWidth="1"
        strokeLinecap="round"
      />
    </svg>
  );
}
