import React from 'react';
import { motion } from 'motion/react';
import {
  Warning,
  ArrowRight,
} from "@phosphor-icons/react";
import { useStore } from '../store/useStore';

export function TitleLossModal() {
  const { titleLossData, setTitleLossData } = useStore();

  if (!titleLossData) return null;

  return (
    <div className="fixed inset-0 z-[200] flex items-center justify-center p-4 bg-bg backdrop-blur-xl">
      
      <motion.div
        initial={{ opacity: 0, scale: 0.85, y: 20 }}
        animate={{ opacity: 1, scale: 1, y: 0, x: [0, -6, 6, -4, 4, 0] }}
        transition={{ 
          scale: { type: "spring", damping: 25, stiffness: 300 },
          x: { duration: 0.4, delay: 0.1 }
        }}
        className="relative w-full max-w-md bg-surface/95 border border-error rounded-3xl p-8  text-center flex flex-col items-center"
      >
        {/* Glow effect */}
        <div className="absolute -top-12 left-1/2 -translate-x-1/2 w-32 h-32 bg-error/15 rounded-full blur-2xl pointer-events-none" />

        <div className="w-20 h-20 rounded-2xl bg-error/15 border border-error flex items-center justify-center text-error mb-6 ">
          <Warning size={40} className="animate-pulse" />
        </div>

        <span className="text-[10px] font-heavy   text-error bg-error/15 border border-error px-3 py-1 rounded-full mb-3">
          Title Lost
        </span>

        <h2 className="text-3xl font-heavy  text-text mb-2 ">
          {titleLossData.title}
        </h2>

        <div className="my-4 px-4 py-3 bg-surface border border-line rounded-2xl w-full">
          <p className="text-error text-sm italic leading-relaxed font-medium">
            "{titleLossData.signature}"
          </p>
        </div>

        <p className="text-xs text-text font-medium mb-8 leading-relaxed">
          {titleLossData.reason || "Your XP dropped below the required threshold. Every setback is temporary. Earn it back."}
        </p>

        <button
          onClick={() => setTitleLossData(null)}
          className="w-full bg-error/15 hover:bg-error/15 text-text font-heavy py-4 rounded-xl flex items-center justify-center gap-2 transition-all  active:scale-95 cursor-pointer text-sm  "
        >
          Continue
          <ArrowRight size={16} />
        </button>
      </motion.div>
    </div>
  );
}
