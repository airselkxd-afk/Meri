import React from 'react';
import { DialogueLine, PortraitId } from '../game/types';

interface DialogueBoxProps {
  line: DialogueLine;
  portraits: Record<PortraitId, string>;
  onAdvance: () => void;
}

export const DialogueBox: React.FC<DialogueBoxProps> = ({ line, portraits, onAdvance }) => {
  const isVaelis = line.portrait === 'vaelis';

  return (
    <div
      className="fixed bottom-6 left-1/2 -translate-x-1/2 z-30 w-[min(780px,92vw)] pointer-events-auto"
      role="region"
      aria-label="Dialogue"
    >
      <div className={`${isVaelis ? 'brass-frame-crimson' : 'brass-frame'} p-4 md:p-5 flex items-center gap-5`}>
        {/* Left: Speaker Heading, Narrative Prose & Continue Action */}
        <div className="flex-1 min-w-0">
          <div className="flex items-baseline gap-3 border-b border-[#9A7B4F]/45 pb-1.5 mb-2.5">
            <span
              className={`font-display font-black text-base md:text-lg tracking-[0.15em] hard-shadow-sm ${
                isVaelis ? 'text-[#FF4A52]' : 'text-[#FFE18C]'
              }`}
            >
              {line.speaker}
            </span>
            <span className="font-display font-semibold text-xs tracking-[0.14em] text-[#A89A82]">
              {line.title}
            </span>
          </div>

          <p className="font-retro text-xl md:text-2xl leading-snug text-[#F0E8D8] hard-shadow-sm">
            “{line.text}”
          </p>

          <div className="mt-3 flex justify-end">
            <button
              type="button"
              onClick={onAdvance}
              className="px-3.5 py-1.5 font-pixel text-[9px] tracking-widest text-[#FFE18C] bg-[#1C1E29] border border-[#9A7B4F] hover:bg-[#8E161D] hover:text-white cursor-pointer"
            >
              [SPACE] CONTINUE
            </button>
          </div>
        </div>

        {/* Right-Aligned Pixel Portrait Frame (Image 2 Lock) */}
        <div
          className={`w-24 h-24 shrink-0 border-2 ${
            isVaelis ? 'border-[#FF3840]' : 'border-[#D9A434]'
          } bg-[#0D0E14] shadow-[inset_0_0_14px_rgba(0,0,0,0.9)] overflow-hidden`}
        >
          <img
            src={portraits[line.portrait]}
            alt={line.speaker}
            className="w-full h-full object-cover pixel-crisp"
          />
        </div>
      </div>
    </div>
  );
};
