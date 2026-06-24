interface AppLogoProps {
  className?: string;
}

/** Brand mark from https://dataengutils.com/favicon.svg */
export function AppLogo({ className }: AppLogoProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 32 32"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <rect width="32" height="32" rx="8" fill="#0d9488" />
      <text
        x="16"
        y="21"
        textAnchor="middle"
        fill="white"
        fontFamily="system-ui, -apple-system, BlinkMacSystemFont, sans-serif"
        fontSize="11"
        fontWeight="700"
      >
        DE
      </text>
    </svg>
  );
}
