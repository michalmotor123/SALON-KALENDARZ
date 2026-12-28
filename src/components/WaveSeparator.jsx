export function WaveSeparator({ fill = '#e6c6db', flip = false, className = '' }) {
  return (
    <div
      className={`w-full overflow-hidden leading-none select-none pointer-events-none ${
        flip ? 'rotate-180' : ''
      } ${className}`}
      aria-hidden="true"
    >
      <svg
        viewBox="0 0 1440 70"
        preserveAspectRatio="none"
        className="w-full h-7 sm:h-11 block"
      >
        <path
          d="M0,32 C180,68 360,0 540,34 C720,68 900,8 1080,36 C1260,64 1350,24 1440,32 L1440,70 L0,70 Z"
          fill={fill}
        />
        <path
          d="M0,32 C180,68 360,0 540,34 C720,68 900,8 1080,36 C1260,64 1350,24 1440,32"
          fill="none"
          stroke="#2d374a"
          strokeWidth="2.5"
        />
      </svg>
    </div>
  )
}
