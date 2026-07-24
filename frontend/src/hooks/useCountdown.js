import { useEffect, useMemo, useState } from 'react';

export default function useCountdown(seconds) {
  const [remaining, setRemaining] = useState(seconds);

  useEffect(() => {
    setRemaining(seconds);
    if (seconds <= 0) {
      return undefined;
    }

    const interval = setInterval(() => {
      setRemaining((current) => {
        if (current <= 1) {
          clearInterval(interval);
          return 0;
        }
        return current - 1;
      });
    }, 1000);

    return () => clearInterval(interval);
  }, [seconds]);

  const formatted = useMemo(() => {
    const minutes = Math.floor(remaining / 60);
    const secs = remaining % 60;
    return `${minutes}:${secs.toString().padStart(2, '0')}`;
  }, [remaining]);

  return { remaining, formatted };
}
