import { motion } from 'motion/react';

/** Kertas miring di dalam stopmap. Diarahkan kursor, kertasnya lurus. */
export function Logo() {
  return (
    <motion.div className="logo" initial="rest" whileHover="straight">
      <svg viewBox="0 0 32 32" aria-hidden="true">
        <path
          fill="#5aa7e6"
          d="M3 9a3 3 0 0 1 3-3h7l3 3h10a3 3 0 0 1 3 3v13a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3z"
        />
        <motion.g
          variants={{ rest: { rotate: -12 }, straight: { rotate: 0 } }}
          style={{ originX: '16px', originY: '16px' }}
        >
          <path fill="#fff" d="M9 4h14v20H9z" />
          <path stroke="#10233b" strokeWidth="1.600" d="M12 9h8M12 12.500h8M12 16h5" />
        </motion.g>
        <path fill="#2f7fc4" d="M3 17h26v8a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3z" />
        <path stroke="#ff4b3e" strokeWidth="2" strokeLinecap="round" d="M7 17h18" />
      </svg>
      Rectifolia
    </motion.div>
  );
}
