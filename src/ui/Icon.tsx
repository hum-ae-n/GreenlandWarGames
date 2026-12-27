/** One small set of line icons, drawn on a 24-unit grid. They take the text colour around them. */
const PATHS = {
  influence: 'M4 20h16M6 20v-9M10 20v-9M14 20v-9M18 20v-9M3 11h18L12 4z',
  economy: 'M4 20V10M10 20V5M16 20v-8M3 20h18M20 8l-3-3-3 3',
  icebreaker: 'M3 15h18l-3 5H7zM8 15V9h7l2 6M11 9V5',
  military: 'M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6zM12 8v7M8.5 11.5h7',
  legitimacy: 'M12 4v16M7 20h10M4 8h16M4 8l-2 6h5zM20 8l-3 6h5z',
  tech: 'M10 3h4M11 3v6l-6 10a1.5 1.5 0 0 0 1.3 2h11.4a1.5 1.5 0 0 0 1.3-2L13 9V3M8 15h8',
  reputation: 'M12 3l2.7 5.7 6.3.8-4.6 4.3 1.2 6.2L12 17l-5.6 3 1.2-6.2L3 9.5l6.3-.8z',
  objectives: 'M12 3a9 9 0 1 0 9 9M12 8a4 4 0 1 0 4 4M12 12l8-8M16 4h4v4',
  actions: 'M13 2L5 13h6l-1 9 8-12h-6z',
  log: 'M5 4h14v16H5zM8.5 8.5h7M8.5 12h7M8.5 15.5h4',
  save: 'M5 4h11l3 3v13H5zM8 4v5h7V4M8 20v-6h8v6',
  settings: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 4.5v5M9 14.5v5',
  help: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.4-1 .9-1 1.7M12 16.5v.2',
  leave: 'M14 4H5v16h9M10 12h11M17 8l4 4-4 4',
  world: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18',
  more: 'M5 12h.01M12 12h.01M19 12h.01',
  close: 'M6 6l12 12M18 6L6 18',
  chevronUp: 'M6 15l6-6 6 6',
  chevronDown: 'M6 9l6 6 6-6',
  chevronLeft: 'M15 6l-6 6 6 6',
  chevronRight: 'M9 6l6 6-6 6',
  locate: 'M12 7a5 5 0 1 0 0 10 5 5 0 0 0 0-10zM12 2v4M12 18v4M2 12h4M18 12h4',
  skip: 'M5 5l8 7-8 7zM13 5l8 7-8 7z',
  nuclear: 'M12 10.5a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3zM9.5 8L7 3.7a9.5 9.5 0 0 1 10 0L14.5 8M8 12.5H3a9.5 9.5 0 0 0 4.8 8L10 16M16 12.5h5a9.5 9.5 0 0 1-4.8 8L14 16',
  ice: 'M12 3v18M4.2 7.5l15.6 9M19.8 7.5l-15.6 9M9.5 4.5L12 7l2.5-2.5M9.5 19.5L12 17l2.5 2.5',
  check: 'M5 13l4.5 4.5L19 7',
  lock: 'M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3',
  warning: 'M12 4l9.5 16h-19zM12 10v5M12 17.5v.2',
  play: 'M7 4l12 8-12 8z',
  dice: 'M5 5h14v14H5zM9 9h.01M15 15h.01M12 12h.01M15 9h.01M9 15h.01',
  news: 'M4 5h13v14H6a2 2 0 0 1-2-2zM17 9h3v8a2 2 0 0 1-2 2h-1M7.5 8.5h6M7.5 12h6M7.5 15.5h4',
  threat: 'M12 3l9 9-9 9-9-9zM12 8v5M12 16v.2',
  opportunity: 'M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0 0 12 3zM9.5 19h5M10.5 21.5h3',
  season: 'M12 3a9 9 0 1 0 0 18zM12 3a9 9 0 0 1 0 18M15 8.5h4.5M15 12h6M15 15.5h4.5',
  eye: 'M2 12c3-5 6.3-7 10-7s7 2 10 7c-3 5-6.3 7-10 7s-7-2-10-7zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z',
  coins: 'M9 4c3.3 0 5.5 1 5.5 2.5S12.3 9 9 9 3.5 8 3.5 6.5 5.7 4 9 4zM3.5 6.5v5C3.5 13 5.7 14 9 14M3.5 11.5v5C3.5 18 5.7 19 9 19M15 11c3.3 0 5.5 1 5.5 2.5S18.3 16 15 16s-5.5-1-5.5-2.5S11.7 11 15 11zM9.5 13.5v4c0 1.5 2.2 2.5 5.5 2.5s5.5-1 5.5-2.5v-4',
  swords: 'M4 4l12 12M4 4v3l10.5 10.5M4 4h3l10.5 10.5M13 19l6-6M17 17l3.5 3.5M20 4h-3l-4 4M20 4v3l-4 4M9.5 14.5L6.5 17.5M5 13l6 6M7 17l-3.5 3.5',
  flag: 'M5 21V4M5 4.5c4-2 7 2 14 0v9c-7 2-10-2-14 0',
  crown: 'M3.5 7l4.5 4 4-6.5 4 6.5 4.5-4-2 11h-13zM5.5 21h13',
  dove: 'M21 6l-2.5-.5A3.5 3.5 0 0 0 12 7.5c0 1.5.3 2.5.3 2.5L4 4c-.5 4.5 1.5 8 5 9.5L3 18c5 3 14 1.5 15.5-6V8zM16 7.5v.1',
  handshake: 'M2 7l4-1.5 4 1.5 2-1 3-.5 3 1 4-1M2 16l3 .5 5 4c1 .7 2 .3 2.5-.5 1 .5 2 0 2.3-1 1 .3 2-.3 2.2-1.3 1.2.2 2-.8 1.8-1.7L22 15M12 6.5l-3.5 4c1 1.5 2.8 1.3 4 0l1-1 5.5 6',
  sonar: 'M12 3a9 9 0 1 0 9 9M12 7.5a4.5 4.5 0 1 0 4.5 4.5M12 12l6-7M12 12v.1M20 7.5v.1',
  files: 'M8 3h7l4 4v10H8zM15 3v4h4M8 7H5v14h11v-4M11 11h5M11 14h5',
  trophy: 'M7 4h10v5a5 5 0 0 1-10 0zM7 6H3.5c0 3 1 5 4 5.5M17 6h3.5c0 3-1 5-4 5.5M12 14v4M8 21c0-2 1.5-3 4-3s4 1 4 3z',
  shield: 'M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6zM12 3v18',
  anchor: 'M12 3a2.2 2.2 0 1 0 0 4.4A2.2 2.2 0 0 0 12 3zM12 7.4V21M8 11h8M4 13c0 5 3.5 8 8 8s8-3 8-8M2.5 15L4 13l2.5 1.5M21.5 15L20 13l-2.5 1.5',
  oil: 'M12 3c4 5 6.5 8 6.5 11.5a6.5 6.5 0 0 1-13 0C5.5 11 8 8 12 3zM9 14.5a3 3 0 0 0 3 3',
  gas: 'M12 21c-4 0-6.5-2.5-6.5-6 0-4 3.5-5.5 3.5-9.5 0 0 3 1 3.5 5 1-.8 1.5-2 1.5-3 2.5 2 4.5 4.5 4.5 7.5 0 3.5-2.5 6-6.5 6zM12 21c-1.8 0-2.8-1.2-2.8-2.8 0-1.5 1.3-2.2 2.3-4.2 1.5 1.2 3.3 2.5 3.3 4.3 0 1.5-1 2.7-2.8 2.7z',
  minerals: 'M7 4h10l4 6-9 11L3 10zM3 10h18M9 10l3 11 3-11-3-6z',
  project: 'M4 21V6h3v15M3 21h18M7 6h12M4 6l3-3 12 3M17 6v5M15 11h4v4h-4zM12 21v-5h9v5',
  contest: 'M12 21s7-6.4 7-11.5a7 7 0 0 0-14 0C5 14.6 12 21 12 21zM12 6v4M12 13v.1',
  clock: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 7v5l3.5 2',
  cable: 'M3 17c3 0 3-10 6-10s3 10 6 10 3-6 6-6M3 14v6M21 8v6',
  city: 'M3 20h18M5 20a7 7 0 0 1 14 0M12 13V9M8.2 14.2L6 10.5M15.8 14.2l2.2-3.7M12 4v2M10 20v-3h4v3',
  seed: 'M12 21v-9M12 12c0-4 2.5-7 7.5-7 0 5-3 7.5-7.5 7.5M12 15c0-3-2-5.5-7-5.5 0 4 2.5 6 7 6M7 21h10',
  camera: 'M3.5 8h4L9 5.5h6L16.5 8h4v11h-17zM12 9.8a3.6 3.6 0 1 0 0 7.2 3.6 3.6 0 0 0 0-7.2zM17.6 10.6h.1',
  space: 'M9.5 9.5l5 5M8 12l4-4 4 4-4 4zM9.5 6.5l-4-4-3 3 4 4M17.5 14.5l4 4-3 3-4-4M5 16a4.5 4.5 0 0 0 3 3M2.5 17A7.5 7.5 0 0 0 7 21.5',
  rescue: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 8.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7zM5.7 5.7l3.8 3.8M14.5 14.5l3.8 3.8M18.3 5.7l-3.8 3.8M9.5 14.5l-3.8 3.8',
} as const;

export type IconName = keyof typeof PATHS;

interface IconProps {
  name: IconName;
  size?: number;
  className?: string;
}

export const Icon: React.FC<IconProps> = ({ name, size = 18, className }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth={name === 'more' || name === 'dice' ? 3 : 1.8}
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
    focusable="false"
    className={className}
  >
    <path d={PATHS[name]} />
  </svg>
);
