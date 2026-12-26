/** Line icons for orders, costs and resources. Drawn here so they look the same on every system. */
const PATHS = {
  influence: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18ZM3 12h18M12 3c3 2.6 4 5.6 4 9s-1 6.4-4 9c-3-2.6-4-5.6-4-9s1-6.4 4-9Z',
  economy: 'M4 19V9M10 19V5M16 19v-7M22 19H2',
  legitimacy: 'M12 4v16M7 20h10M4 7h16M4 7l-2 6h5L4 7ZM20 7l-3 6h5l-2-6Z',
  readiness: 'M12 3l8 3v5c0 5-3.4 8.3-8 10-4.6-1.7-8-5-8-10V6l8-3Z',
  oil: 'M12 3c4 5 6 8 6 11a6 6 0 0 1-12 0c0-3 2-6 6-11Z',
  gas: 'M12 21c-4 0-6-2.6-6-6 0-4 4-5 3-11 5 2 9 6.5 9 11 0 3.4-2 6-6 6ZM12 21c-1.6 0-2.5-1.2-2.5-2.800S11 15.5 12 13.500c1.2 2 2.5 3 2.5 4.700S13.6 21 12 21Z',
  minerals: 'M7 4h10l4 6-9 10L3 10l4-6ZM3 10h18M9 10l3 10 3-10-3-6-3 6Z',
  fish: 'M3 12c4-6 10-6 14 0-4 6-10 6-14 0ZM17 12l4-4v8l-4-4ZM7.5 11.500h.01',
  shipping: 'M4 15h16l-2.5 5h-11L4 15ZM7 15V9h8v6M11 9V5',
  ice: 'M12 3v18M4.2 7.500l15.6 9M19.8 7.500l-15.6 9M9 4l3 2.500L15 4M9 20l3-2.5 3 2.5',
  garrison: 'M4 20V9l3 2V8l5 3 5-3v3l3-2v11H4ZM10 20v-5h4v5',
  claim: 'M6 21V4M6 4h12l-3 4 3 4H6',
  explore: 'M10.5 4a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13ZM15.5 15.5 21 21',
  extract: 'M12 3 6 21M12 3l6 18M8 15h8M9.7 10h4.600M4 21h16',
  toll: 'M4 20V6M4 9h16M8 9v3M13 9v3M18 9v3M20 6v6',
  negotiate: 'M3 5h12v8H9l-4 3v-3H3V5ZM18 9h3v8h-2v3l-4-3h-4',
  invest: 'M4 19 10 12l4 4 7-9M15 7h6v6',
  pressure: 'M12 3v8M8 7l4 4 4-4M4 15h16M7 19h10',
  patrol: 'M12 5v15M12 5a2 2 0 1 0 0-.01M5 13c0 4 3 7 7 7s7-3 7-7M8 9h8',
  intel: 'M2 12c5-7 15-7 20 0-5 7-15 7-20 0ZM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6Z',
  support: 'M4 12h16v9H4v-9ZM8 12V3h8v9M9.500 16.500h5M10.500 7l1.200 1.300L14 5.800',
  answer: 'M4 10v4h3l7 5V5l-7 5H4ZM17.500 9a4 4 0 0 1 0 6M20 6.500a8 8 0 0 1 0 11',
  operation: 'M12 5a7 7 0 1 0 0 14 7 7 0 0 0 0-14ZM12 2v6M12 16v6M2 12h6M16 12h6',
  diplomatic: 'M3 5h12v8H9l-4 3v-3H3V5ZM18 9h3v8h-2v3l-4-3h-4',
  economic: 'M4 19V9M10 19V5M16 19v-7M22 19H2',
  military: 'M12 3l8 3v5c0 5-3.4 8.3-8 10-4.6-1.7-8-5-8-10V6l8-3Z',
  covert: 'M2 12c5-7 15-7 20 0-5 7-15 7-20 0ZM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6Z',
  landmark: 'M3 21h18M5 21v-9M9.700 21v-9M14.300 21v-9M19 21v-9M3 12h18M4 12a8 7 0 0 1 16 0M12 5V2',
  close: 'M5 5l14 14M19 5 5 19',
  chevron: 'M6 9l6 6 6-6',
} as const;

export type OrderIconName = keyof typeof PATHS;

export const OrderIcon: React.FC<{ name: OrderIconName; size?: number }> = ({ name, size = 16 }) => (
  <svg
    className="zone-icon" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
    strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false"
  >
    <path d={PATHS[name]} />
  </svg>
);
