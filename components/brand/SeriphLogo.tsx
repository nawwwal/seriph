'use client';

type SeriphLogoProps = {
  className?: string;
  label?: string;
  compact?: boolean;
  move?: { duration: number; ease?: [number, number, number, number] };
};

export default function SeriphLogo({
  className,
  label,
}: SeriphLogoProps) {
  return (
    <span
      className={`inline-flex items-center leading-none ${className ?? ''}`}
      role={label ? 'img' : undefined}
      aria-label={label}
    >
      <span
        aria-hidden="true"
        className="block w-full leading-none"
        style={{
          aspectRatio: '193 / 48',
          backgroundColor: 'currentColor',
          maskImage: "url('/seriph-logo.svg')",
          maskPosition: 'center',
          maskRepeat: 'no-repeat',
          maskSize: 'contain',
          WebkitMaskImage: "url('/seriph-logo.svg')",
          WebkitMaskPosition: 'center',
          WebkitMaskRepeat: 'no-repeat',
          WebkitMaskSize: 'contain',
        }}
      />
      {label ? <span className="sr-only">{label}</span> : null}
    </span>
  );
}
