interface BrandLogoProps {
  size?: number;
  compact?: boolean;
}

export function BrandLogo({ size = 22, compact = false }: BrandLogoProps) {
  const markSize = Math.max(18, size);

  return (
    <span className="inline-flex items-center gap-2">
      <svg
        width={markSize}
        height={markSize}
        viewBox="0 0 32 32"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-label="NitroFlow logo"
        role="img"
      >
        {/* Inline CSS properties resolve CSS variables reliably, unlike SVG
            presentation attributes such as fill="rgb(var(--...))". */}
        <rect
          x="2"
          y="2"
          width="28"
          height="28"
          rx="8"
          style={{ fill: 'rgb(var(--nf-accent, 50 103 168))' }}
        />
        <path
          d="M10 22.5L14.5 9.5h3L13 22.5h-3zm6 0l4.5-13h3L19 22.5h-3z"
          style={{ fill: 'rgb(var(--nf-on-accent, 255 255 255))' }}
        />
      </svg>

      {!compact ? (
        <span className="inline-flex items-center font-semibold tracking-tight text-fluent-text">
          <span>Nitro</span>
          <span className="text-fluent-accent">Flow</span>
        </span>
      ) : null}
    </span>
  );
}
