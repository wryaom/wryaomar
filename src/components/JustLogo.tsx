interface JustLogoProps {
  size?: 'sm' | 'md' | 'lg';
  showText?: boolean;
}

export function JustLogo({ size = 'md', showText = true }: JustLogoProps) {
  const iconSize = size === 'sm' ? 'h-7 w-7' : size === 'lg' ? 'h-10 w-10' : 'h-8 w-8';
  const textSize = size === 'sm' ? 'text-base' : size === 'lg' ? 'text-2xl' : 'text-lg';

  return (
    <span className="inline-flex items-center gap-2 select-none whitespace-nowrap shrink-0">
      <svg
        viewBox="0 0 36 36"
        className={`${iconSize} shrink-0`}
        aria-hidden="true"
        fill="none"
      >
        <rect width="36" height="36" rx="10" className="fill-[#0F172A] dark:fill-[#2563EB]" />
        <path
          d="M22.5 9.5V20.5C22.5 23.8137 19.8137 26.5 16.5 26.5C14.12 26.5 12.06 25.11 11.09 23.1"
          stroke="#FFFFFF"
          strokeWidth="3.2"
          strokeLinecap="round"
        />
        <rect x="20.7" y="9.2" width="3.6" height="3.6" rx="1" fill="#60A5FA" className="dark:fill-[#BFDBFE]" />
      </svg>
      {showText && (
        <span
          className={`font-brand font-extrabold tracking-tight text-[#0F172A] dark:text-white ${textSize}`}
          dir="ltr"
        >
          JUST
        </span>
      )}
    </span>
  );
}
