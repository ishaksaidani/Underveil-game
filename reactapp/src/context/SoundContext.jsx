import { createContext, useContext, useState, useCallback, useRef } from 'react';

const SoundContext = createContext(null);

export function SoundProvider({ children }) {
  const [muted, setMuted] = useState(() => localStorage.getItem('muted') === 'true');
  const [volume, setVolumeState] = useState(() => {
    const stored = localStorage.getItem('volume');
    return stored ? parseFloat(stored) : 0.5;
  });

  const audioRef = useRef({});

  const toggleMute = useCallback(() => {
    setMuted((prev) => {
      const next = !prev;
      localStorage.setItem('muted', String(next));
      return next;
    });
  }, []);

  const setVolume = useCallback((v) => {
    setVolumeState(v);
    localStorage.setItem('volume', String(v));
  }, []);

  const play = useCallback(
    (soundName) => {
      if (muted) return;
      // Sound effects would be loaded from /assets/sounds/
      // For now, this is a no-op placeholder
      try {
        if (!audioRef.current[soundName]) {
          audioRef.current[soundName] = new Audio(`/assets/sounds/${soundName}.mp3`);
        }
        const audio = audioRef.current[soundName];
        audio.volume = volume;
        audio.currentTime = 0;
        audio.play().catch(() => {});
      } catch {
        // Ignore audio errors
      }
    },
    [muted, volume]
  );

  return (
    <SoundContext.Provider value={{ muted, volume, toggleMute, setVolume, play }}>
      {children}
    </SoundContext.Provider>
  );
}

export function useSound() {
  const context = useContext(SoundContext);
  if (!context) throw new Error('useSound must be used within SoundProvider');
  return context;
}
