// Pixel portraits of the leaders and the emblems of the powers.
// The title screen loads this file, so it must never import the rules of the game.

import { useEffect, useState } from 'react';
import { mergePixels, GRID, portraitShapes } from '../features/leaders/portrait';
import type { Face, Mood } from '../features/leaders/portrait';
import { useSettings } from '../features/settings/settingsStore';

export type LeaderId =
  | 'trump' | 'putin' | 'xi' | 'kim'
  | 'burnham' | 'macron' | 'merz' | 'carney'
  | 'nato_chief' | 'eu_president' | 'frederiksen' | 'store'
  | 'stubb' | 'modi' | 'erdogan' | 'indigenous_elder'
  | 'lukashenko' | 'nielsen';

export type PortraitMood = Mood;

interface PixelPortraitProps {
  leader: LeaderId;
  size?: number;
  className?: string;
  mood?: PortraitMood;
  /** Moves the mouth. It stays still when motion is reduced. */
  speaking?: boolean;
}

export const LEADER_NAMES: Record<LeaderId, string> = {
  trump: 'Donald Trump',
  putin: 'Vladimir Putin',
  xi: 'Xi Jinping',
  kim: 'Kim Jong Un',
  burnham: 'Andy Burnham',
  macron: 'Emmanuel Macron',
  merz: 'Friedrich Merz',
  carney: 'Mark Carney',
  nato_chief: 'NATO Secretary General',
  eu_president: 'Ursula von der Leyen',
  frederiksen: 'Mette Frederiksen',
  store: 'Jonas Gahr Støre',
  stubb: 'Alexander Stubb',
  modi: 'Narendra Modi',
  erdogan: 'Recep Erdogan',
  indigenous_elder: 'Permanent Participant',
  lukashenko: 'Alexander Lukashenko',
  nielsen: 'Jens-Frederik Nielsen',
};

/** Where the last word of the full name is not the name people use. */
const SHORT_NAMES: Partial<Record<LeaderId, string>> = {
  xi: 'Xi', kim: 'Kim', eu_president: 'von der Leyen', nato_chief: 'NATO', indigenous_elder: LEADER_NAMES.indigenous_elder,
};

/** One name, for a caption or in a sentence: "Putin", "Xi". */
export const shortNameOf = (leader: LeaderId): string => SHORT_NAMES[leader] ?? LEADER_NAMES[leader].split(' ').pop()!;

export const LEADER_FACTIONS: Record<LeaderId, string> = {
  trump: 'usa',
  putin: 'russia',
  xi: 'china',
  kim: 'north_korea',
  burnham: 'uk',
  macron: 'france',
  merz: 'germany',
  carney: 'canada',
  nato_chief: 'nato',
  eu_president: 'eu',
  frederiksen: 'denmark',
  store: 'norway',
  stubb: 'finland',
  modi: 'india',
  erdogan: 'turkey',
  indigenous_elder: 'indigenous',
  lukashenko: 'belarus',
  nielsen: 'denmark',
};

const BLINK_MS = 130;
const MOUTH_MS = 95;
/** Below this size a blink is a flicker of one pixel, so small portraits hold still. */
const LIVELY_FROM = 48;

/** Milliseconds of open eyes between two blinks: never twice the same, now and then a quick second one. */
const nextBlink = (): number => (Math.random() < 0.15 ? 220 : 2200 + Math.random() * 4300);

const useBlink = (on: boolean): boolean => {
  const [shut, setShut] = useState(false);
  useEffect(() => {
    if (!on) return;
    const timer = window.setTimeout(() => setShut(s => !s), shut ? BLINK_MS : nextBlink());
    return () => window.clearTimeout(timer);
  }, [on, shut]);
  return on && shut;
};

const useMouth = (on: boolean): Face['mouth'] => {
  const [shape, setShape] = useState<Face['mouth']>(0);
  useEffect(() => {
    if (!on) return;
    setShape(1);
    // Any shape but the present one, so the mouth never sticks.
    const timer = window.setInterval(
      () => setShape(now => ((now + 1 + Math.floor(Math.random() * 2)) % 3) as Face['mouth']), MOUTH_MS,
    );
    return () => window.clearInterval(timer);
  }, [on]);
  return on ? shape : 0;
};

interface PixelsProps {
  shapes: [color: string, path: string][];
  grid: number;
  size: number;
  className: string;
}

const Pixels: React.FC<PixelsProps> = ({ shapes, grid, size, className }) => (
  <svg
    width={size}
    height={size}
    viewBox={`0 0 ${grid} ${grid}`}
    className={className}
    shapeRendering="crispEdges"
    aria-hidden="true"
    focusable="false"
  >
    {shapes.map(([color, path]) => <path key={color} fill={color} d={path} />)}
  </svg>
);

export const PixelPortrait: React.FC<PixelPortraitProps> = ({
  leader, size = 64, className = '', mood = 'neutral', speaking = false,
}) => {
  const { reducedMotion } = useSettings();
  const blink = useBlink(!reducedMotion && size >= LIVELY_FROM);
  const mouth = useMouth(speaking && !reducedMotion);
  return (
    <Pixels
      shapes={portraitShapes(leader, { mood, blink, mouth })}
      grid={GRID}
      size={size}
      className={`pixel-portrait ${className}`}
    />
  );
};

const PALETTE: Record<string, string> = {
  2: '#FFFFFF',
  3: '#FFD700',
  8: '#FF6B6B',
  9: '#4169E1',
};

// Faction icons (simplified logos), one character a pixel
export type FactionIconId = 'usa' | 'russia' | 'china' | 'nato' | 'eu' | 'uk' | 'canada' | 'norway' | 'denmark' | 'finland' | 'greenland';

const FACTION_ICONS: Record<FactionIconId, string[]> = {
  usa: [ // Stars and stripes hint
    '0000999999990000',
    '0092929888888000',
    '0929292222222900',
    '0992929888888900',
    '0929292222222900',
    '0992929888888900',
    '0922222222222900',
    '0988888888888900',
    '0922222222222900',
    '0988888888888900',
    '0922222222222900',
    '0099999999999000',
    '0000000000000000',
    '0000000000000000',
    '0000000000000000',
    '0000000000000000',
  ],
  russia: [ // Tricolor
    '0000000000000000',
    '0000000000000000',
    '0022222222222200',
    '0022222222222200',
    '0022222222222200',
    '0022222222222200',
    '0099999999999900',
    '0099999999999900',
    '0099999999999900',
    '0099999999999900',
    '0088888888888800',
    '0088888888888800',
    '0088888888888800',
    '0088888888888800',
    '0000000000000000',
    '0000000000000000',
  ],
  china: [ // Red with stars
    '0000000000000000',
    '0088888888888800',
    '0083883888888800',
    '0088338888888800',
    '0083333888888800',
    '0088338388888800',
    '0083883888888800',
    '0088888838888800',
    '0088888888888800',
    '0088888888888800',
    '0088888888888800',
    '0088888888888800',
    '0088888888888800',
    '0088888888888800',
    '0000000000000000',
    '0000000000000000',
  ],
  nato: [ // NATO compass rose
    '0000000220000000',
    '0000002992000000',
    '0000029999200000',
    '0000299999920000',
    '0002999999992000',
    '0029999999999200',
    '0299999229999920',
    '2999992222999992',
    '2999992222999992',
    '0299999229999920',
    '0029999999999200',
    '0002999999992000',
    '0000299999920000',
    '0000029999200000',
    '0000002992000000',
    '0000000220000000',
  ],
  eu: [ // EU stars circle
    '0000000000000000',
    '0000003003000000',
    '0000300000030000',
    '0003000000003000',
    '0030099999900300',
    '0000999999990000',
    '0309999999999030',
    '0009999999999000',
    '0009999999999000',
    '0309999999999030',
    '0000999999990000',
    '0030099999900300',
    '0003000000003000',
    '0000300000030000',
    '0000003003000000',
    '0000000000000000',
  ],
  uk: [ // Union Jack simplified
    '0000000000000000',
    '0998999229998990',
    '0999899229989990',
    '0899989229899980',
    '0989998228999890',
    '0998999229998990',
    '0999899229989990',
    '0222222222222220',
    '0222222222222220',
    '0999899229989990',
    '0998999229998990',
    '0989998228999890',
    '0899989229899980',
    '0999899229989990',
    '0998999229998990',
    '0000000000000000',
  ],
  canada: [ // Maple leaf
    '0000000880000000',
    '0000008888000000',
    '0000008888000000',
    '0800088888800080',
    '0880888888880880',
    '0088888888888800',
    '0008888888888000',
    '0088888888888800',
    '0888088888808880',
    '0880008888000880',
    '0000008888000000',
    '0000008888000000',
    '0000000880000000',
    '0000000000000000',
    '0000000000000000',
    '0000000000000000',
  ],
  norway: [ // Norwegian cross
    '0000000000000000',
    '0888892298888880',
    '0888892298888880',
    '0888892298888880',
    '0888892298888880',
    '0999992299999990',
    '0222222222222220',
    '0222222222222220',
    '0999992299999990',
    '0888892298888880',
    '0888892298888880',
    '0888892298888880',
    '0888892298888880',
    '0888892298888880',
    '0000000000000000',
    '0000000000000000',
  ],
  denmark: [ // Danish cross
    '0000000000000000',
    '0888822888888880',
    '0888822888888880',
    '0888822888888880',
    '0888822888888880',
    '0888822888888880',
    '0222222222222220',
    '0222222222222220',
    '0888822888888880',
    '0888822888888880',
    '0888822888888880',
    '0888822888888880',
    '0888822888888880',
    '0888822888888880',
    '0000000000000000',
    '0000000000000000',
  ],
  finland: [ // Finnish cross
    '0000000000000000',
    '0222299222222220',
    '0222299222222220',
    '0222299222222220',
    '0222299222222220',
    '0222299222222220',
    '0999999999999990',
    '0999999999999990',
    '0222299222222220',
    '0222299222222220',
    '0222299222222220',
    '0222299222222220',
    '0222299222222220',
    '0222299222222220',
    '0000000000000000',
    '0000000000000000',
  ],
  greenland: [ // Greenland flag
    '0000000000000000',
    '0222222222222220',
    '0222222222222220',
    '0222222222222220',
    '0222888888222220',
    '0228888888822220',
    '0288882288882220',
    '0288822228882220',
    '0888822228888880',
    '0888882288888880',
    '0888888888888880',
    '0888888888888880',
    '0888888888888880',
    '0888888888888880',
    '0000000000000000',
    '0000000000000000',
  ],
};

const ICON_GRID = 16;
const iconShapes = new Map<FactionIconId, [string, string][]>();

interface FactionIconProps {
  faction: FactionIconId;
  size?: number;
  className?: string;
}

export const FactionIcon: React.FC<FactionIconProps> = ({ faction, size = 32, className = '' }) => {
  const icon = FACTION_ICONS[faction];
  if (!icon) return null;
  let shapes = iconShapes.get(faction);
  if (!shapes) iconShapes.set(faction, shapes = mergePixels([...icon.join('')].map(c => PALETTE[c]), ICON_GRID));
  return <Pixels shapes={shapes} grid={ICON_GRID} size={size} className={`faction-icon ${className}`} />;
};

export default PixelPortrait;
