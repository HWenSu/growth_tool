import { Timer } from 'lucide-react';
import { useNavigate } from 'react-router';
import { useTimerSettings } from '@/core/timer/settings';
import { isActive, startTimer, useTimer, type Target } from '@/core/timer/timer';
import { Button } from './Button';
import { showToast } from './toast';

/** 直接對某個待辦或專案開始計時 */
export function StartFocusButton({ target }: { target: Target }) {
  const navigate = useNavigate();
  const start = () => {
    if (isActive(useTimer.getState().timer)) showToast('已經有一輪正在計時，請先結束它');
    else startTimer('focus', useTimerSettings.getState().focusMinutes, target);
    void navigate('/focus');
  };
  return (
    <Button onClick={start} className="inline-flex items-center gap-2">
      <Timer size={18} aria-hidden />
      開始專注
    </Button>
  );
}
