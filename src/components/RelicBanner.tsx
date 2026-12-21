import React from 'react';
import { RelicInfo } from '../game/types';

interface RelicBannerProps {
  relic: RelicInfo;
}

export const RelicBanner: React.FC<RelicBannerProps> = ({ relic }) => {
  return (
    <div
      className="fixed top-20 left-1/2 -translate-x-1/2 z-30 w-[min(560px,90vw)] pointer-events-none"
      role="status"
      aria-live="polite"
    >
      <div className="border-2 border-[#FFE18C] bg-[#161310]/96 px-6 py-4 shadow-[0_10px_30px_rgba(0,0,0,0.92)] text-center">
        <div className="font-pixel text-[10px] tracking-[0.26em] text-[#FFB347] hard-shadow-sm">
          RELIC ACQUIRED
        </div>
        <h2 className="mt-1.5 font-display font-black text-xl md:text-2xl tracking-[0.16em] text-[#FFF1C2] hard-shadow">
          {relic.name}
        </h2>
        <div className="my-2 h-[1px] bg-[#D9A434]/50 w-48 mx-auto" />
        <p className="font-retro text-lg text-[#2EE6D6] leading-tight hard-shadow-sm">
          {relic.gameplayEffect}
        </p>
      </div>
    </div>
  );
};
