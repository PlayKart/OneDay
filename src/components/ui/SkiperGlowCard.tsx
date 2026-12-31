import React, { ReactNode } from "react";
import { motion } from "motion/react";

interface SkiperGlowCardProps {
  children: ReactNode;
  className?: string;
  glowColor?: "amber" | "cyan" | "neutral" | "emerald";
  onClick?: () => void;
}

export const SkiperGlowCard: React.FC<SkiperGlowCardProps> = ({
  children,
  className = "",
  glowColor = "amber",
  onClick,
}) => {
  const glowStyles = {
    amber: "hover:border-accent ",
    cyan: "hover:border-line ",
    neutral: "hover:border-line ",
    emerald: "hover:border-line ",
  };

  return (
    <motion.div
      whileHover={{ y: -2, scale: 1.005 }}
      transition={{ duration: 0.2, ease: "easeOut" }}
      onClick={onClick}
      className={`relative rounded-2xl bg-surface border border-line/[0.08] p-5 sm:p-6 transition-all duration-300 backdrop-blur-xl ${glowStyles[glowColor]} ${
        onClick ? "cursor-pointer" : ""
      } ${className}`}
    >
      <div className="relative z-10">{children}</div>
    </motion.div>
  );
};
