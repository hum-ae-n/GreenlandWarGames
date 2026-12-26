import type { CSSProperties } from 'react';
import type { NewsKind } from './templates';
import './NewsScene.css';

type SceneId = 'flag' | 'battle' | 'radar' | 'port' | 'storm' | 'station';

const SCENE_OF: Record<NewsKind, SceneId> = {
  claim: 'flag', capture: 'flag', goal: 'flag', end: 'flag', award: 'flag', prize: 'flag', vote: 'flag',
  battle: 'battle', crisis: 'radar', threat: 'radar', alert: 'radar', worse: 'radar', contest: 'radar', anger: 'radar',
  treaty: 'port', deal: 'port', sanction: 'port', blockade: 'port', venture: 'port', build: 'port', project: 'port',
  weather: 'storm',
  world: 'station', discovery: 'station', research: 'station', better: 'station', relief: 'station', answer: 'station',
  monument: 'station', landmark: 'flag', praise: 'station', campaign: 'station',
};

const Ship = ({ x, y, flip = false, color, className = '' }: {
  x: number; y: number; flip?: boolean; color: string; className?: string;
}) => (
  <g transform={`translate(${x} ${y})${flip ? ' scale(-1 1)' : ''}`}>
    <g className={`scene-bob ${className}`}>
      <path d="M-26 0h52l-7 10h-38z" fill="#33496a" />
      <path d="M-26 0h52l-1.5 2h-49z" fill={color} />
      <path d="M-14-9h20v9h-20zM-8-16h9v7h-9zM-4-23h2v7h-2zM10-4h12v2h-12z" fill="#6f87a8" />
      <path d="M-11-6h3v2h-3zM-5-6h3v2h-3zM1-6h3v2h-3z" fill="#ffe9a8" />
    </g>
  </g>
);

const Foreground = ({ scene, color }: { scene: SceneId; color: string }) => {
  switch (scene) {
    case 'flag':
      return (
        <>
          <path d="M34 98l14-16 22-5 30 1 34 3 20 17z" fill="#dcecf8" />
          <path d="M34 98l14-16 10 9-6 7zM112 80l22 1 20 17h-28z" fill="#9dbad3" />
          <path d="M94 22h3v60h-3z" fill="#e6eef8" />
          <g className="scene-hoist">
            <path className="scene-wave" d="M97 24c12-6 20 5 38-1v24c-18 6-26-5-38 1z" fill={color} />
          </g>
          <path d="M72 66h6v12h-6zM112 68h6v12h-6zM72 60h6v6h-6zM112 62h6v6h-6z" fill="#22324c" />
        </>
      );
    case 'battle':
      return (
        <>
          <Ship x={44} y={86} color={color} />
          <Ship x={158} y={84} flip color="#8fa3bd" className="is-late" />
          <path className="scene-shot" d="M68 80q32-26 64 0" fill="none" stroke="#ffd76a" strokeWidth="2.5" strokeDasharray="7 200" />
          <path className="scene-shot is-back" d="M134 78q-32-20-62 2" fill="none" stroke="#ff9a6b" strokeWidth="2.5" strokeDasharray="7 200" />
          <g className="scene-blast">
            <path d="M150 50l5 13 13-5-5 13 13 5-13 5 5 11-13-4-5 11-5-11-13 4 5-11-13-5 13-5-5-13 13 5z" fill="#ffb347" />
            <circle cx="150" cy="76" r="8" fill="#fff3c4" />
          </g>
          <g className="scene-smoke" fill="#4a5a74"><circle cx="162" cy="58" r="8" /><circle cx="170" cy="44" r="10" /></g>
        </>
      );
    case 'radar':
      return (
        <>
          <g fill="none" stroke="#5bd68a" strokeOpacity="0.55">
            <circle cx="100" cy="62" r="46" fill="#07231c" />
            <circle cx="100" cy="62" r="31" /><circle cx="100" cy="62" r="16" />
            <path d="M54 62h92M100 16v92" />
          </g>
          <path className="scene-sweep" d="M100 62L100 16A46 46 0 0 1 139 38z" fill="#5bd68a" fillOpacity="0.45" />
          <g fill={color}>
            <circle className="scene-blip" cx="122" cy="44" r="4" />
            <circle className="scene-blip is-late" cx="82" cy="80" r="3.5" />
            <circle className="scene-blip is-later" cx="112" cy="86" r="3" />
          </g>
        </>
      );
    case 'port':
      return (
        <>
          <path d="M126 96h74v24h-74z" fill="#2a3b57" />
          <path d="M150 96V38h5v58zM182 96V38h5v58zM112 38h82v5h-82zM150 30h30v8h-30z" fill="#7d93b3" />
          <g className="scene-crane">
            <path d="M121 43h1v22h-1z" fill="#cfdcec" />
            <path d="M112 65h20v11h-20z" fill={color} />
          </g>
          <g className="scene-bob">
            <path d="M22 88h100l-9 13H34z" fill="#33496a" />
            <path d="M22 88h100l-1 2H23z" fill={color} />
            <path d="M30 66h12v22H30zM33 60h6v6h-6z" fill="#cfdcec" />
            <path d="M48 77h16v11H48zM84 77h16v11H84z" fill="#d98a5b" />
            <path d="M66 77h16v11H66zM48 65h16v11H48z" fill="#5f9f8b" />
          </g>
        </>
      );
    case 'storm':
      return (
        <>
          <path d="M0 102l24-24 14 10 22-30 18 22 16-12 24 32z" fill="#dcecf8" />
          <path d="M60 58l18 22 16-12 6 9-14 25H52z" fill="#9dbad3" />
          <g className="scene-gust" stroke="#e6eef8" strokeOpacity="0.8" strokeWidth="2" strokeLinecap="round">
            {Array.from({ length: 22 }, (_, i) => {
              const x = (i * 47) % 230;
              const y = (i * 29) % 112;
              return <path key={i} d={`M${x} ${y}l-${7 + (i % 3) * 5} 4`} />;
            })}
          </g>
        </>
      );
    case 'station':
      return (
        <>
          <path d="M0 98q50-12 100-6t100-4v32H0z" fill="#dcecf8" />
          <path d="M58 90V74a22 22 0 0 1 44 0v16z" fill={color} />
          <path d="M58 90V74a22 22 0 0 1 8-17v33z" fill="#000" fillOpacity="0.2" />
          <path d="M74 76h12v14H74zM108 72h34v18h-34z" fill="#33496a" />
          <path d="M113 77h6v6h-6zM123 77h6v6h-6zM133 77h4v6h-4z" fill="#ffe9a8" />
          <path d="M152 90V40h2v50zM146 46h14v2h-14z" fill="#9fb3cc" />
          <g className="scene-ping" fill="none" stroke="#6cc6ff" strokeWidth="2">
            <circle cx="153" cy="40" r="6" /><circle cx="153" cy="40" r="13" />
          </g>
        </>
      );
  }
};

/** A small moving picture for a story: night sky, northern lights, sea, and what happened in front. Decoration only. */
export const NewsScene: React.FC<{ kind: NewsKind | null; color: string; still?: boolean; className?: string }> = ({
  kind, color, still = false, className = '',
}) => (
  <svg
    className={`scene ${still ? 'scene--still' : ''} ${className}`}
    viewBox="0 0 200 120"
    preserveAspectRatio="xMidYMid slice"
    aria-hidden="true"
    style={{ '--scene': color } as CSSProperties}
  >
    <path d="M0 0h200v120H0z" fill="#0a1a30" />
    <path d="M0 48h200v40H0z" fill="#12305a" />
    <g fill="#dfeaf7">
      {Array.from({ length: 16 }, (_, i) => (
        <rect key={i} x={(i * 53 + 11) % 200} y={(i * 17 + 5) % 46} width={i % 3 ? 1.2 : 2} height={i % 3 ? 1.2 : 2} />
      ))}
    </g>
    <path className="scene-aurora" d="M-20 34q40-30 80-10t80-8 80 6v14q-40-16-80 0t-80 6-80 10z" fill="#4fd08a" fillOpacity="0.3" />
    <path className="scene-aurora is-late" d="M-20 24q50-22 90 0t130-10v10q-60 16-110 6T-20 42z" fill="var(--scene)" fillOpacity="0.28" />
    <path d="M0 88h200v32H0z" fill="#0e2747" />
    <g className="scene-sea" fill="#2f5f91">
      {Array.from({ length: 9 }, (_, i) => (
        <path key={i} d={`M${(i * 61) % 240 - 20} ${96 + (i % 3) * 8}h${14 + (i % 4) * 6}v1.5h-${14 + (i % 4) * 6}z`} />
      ))}
    </g>
    <Foreground scene={kind ? SCENE_OF[kind] : 'station'} color={color} />
  </svg>
);
