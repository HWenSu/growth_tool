import { useTimerSettings } from './settings';

let audio: AudioContext | null = null;

/** 在使用者點擊時先啟用聲音，時間到時才播得出來 */
export function unlockSound() {
  try {
    audio ??= new AudioContext();
    void audio.resume();
  } catch {
    // 不支援聲音時只顯示畫面提示
  }
}

function beep() {
  if (!audio) return;
  [0, 0.35, 0.7].forEach((delay, i) => {
    const start = audio!.currentTime + delay;
    const osc = audio!.createOscillator();
    const gain = audio!.createGain();
    osc.frequency.value = i === 2 ? 880 : 660;
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(0.25, start + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.3);
    osc.connect(gain).connect(audio!.destination);
    osc.start(start);
    osc.stop(start + 0.3);
  });
}

export function ring(message: string) {
  if (useTimerSettings.getState().sound) beep();
  try {
    if ('Notification' in window && Notification.permission === 'granted' && document.hidden) {
      new Notification('成長 OS', { body: message, tag: 'focus-timer' });
    }
  } catch {
    // Android Chrome 不允許網頁直接建立通知，略過即可
  }
}
