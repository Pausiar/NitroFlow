import type { SVGProps } from "react";

export function Logo({ size = 28, ...props }: { size?: number } & SVGProps<SVGSVGElement>) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      {...props}
    >
      <rect x="2" y="2" width="28" height="28" rx="8" fill="rgb(var(--nf-accent))" />
      <path
        d="M10 22.5L14.5 9.5h3L13 22.5h-3zm6 0l4.5-13h3L19 22.5h-3z"
        fill="rgb(var(--nf-on-accent))"
      />
    </svg>
  );
}

export function LogoMark({ className = "" }: { className?: string }) {
  return (
    <span className={`inline-flex items-center gap-2 font-bold tracking-tight ${className}`}>
      <Logo size={26} />
      <span className="text-[1.05rem] text-text">
        Nitro<span className="text-accent">Flow</span>
      </span>
    </span>
  );
}