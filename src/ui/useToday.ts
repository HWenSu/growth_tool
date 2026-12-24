import { useEffect, useState } from 'react';
import { toDateKey } from '@/core/utils/date';

/** 今天的日期。頁面開著過夜，或手機隔天再切回來時會自動更新 */
export function useToday(): string {
  const [today, setToday] = useState(() => toDateKey());
  useEffect(() => {
    const check = () => setToday(toDateKey());
    const timer = setInterval(check, 60_000);
    document.addEventListener('visibilitychange', check);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', check);
    };
  }, []);
  return today;
}
