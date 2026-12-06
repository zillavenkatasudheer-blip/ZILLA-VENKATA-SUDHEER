export type NotificationToneStyle = 'chime' | 'bell' | 'soft';

export interface SoundPreferences {
  message: boolean;
  callRingtone: boolean;
  callEnded: boolean;
  poll: boolean;
  deadline: boolean;
}

export const DEFAULT_SOUND_PREFERENCES: SoundPreferences = {
  message: true,
  callRingtone: true,
  callEnded: true,
  poll: true,
  deadline: true,
};

let audioCtx: AudioContext | null = null;
let ringtoneInterval: ReturnType<typeof setInterval> | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  if (!audioCtx) {
    audioCtx = new Ctx();
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {
      // Autoplay policies require user gesture before resuming AudioContext
    });
  }
  return audioCtx;
}

function playTone(
  freq: number,
  durationSec: number,
  options: {
    type?: OscillatorType;
    volume?: number;
    delaySec?: number;
    endFreq?: number;
  } = {}
) {
  const ctx = getAudioContext();
  if (!ctx) return;

  try {
    const now = ctx.currentTime + (options.delaySec || 0);
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = options.type || 'sine';
    osc.frequency.setValueAtTime(freq, now);
    if (options.endFreq) {
      osc.frequency.exponentialRampToValueAtTime(options.endFreq, now + durationSec);
    }

    const peakVol = options.volume ?? 0.12;
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(peakVol, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now);
    osc.stop(now + durationSec + 0.02);
  } catch {
    // Ignore audio synthesis errors in restricted contexts
  }
}

export function playNotificationSound(
  event: keyof SoundPreferences,
  toneStyle: NotificationToneStyle = 'chime'
) {
  const wave: OscillatorType = toneStyle === 'bell' ? 'triangle' : 'sine';
  const baseVol = toneStyle === 'soft' ? 0.07 : 0.12;

  switch (event) {
    case 'message': {
      const f1 = toneStyle === 'bell' ? 880 : toneStyle === 'soft' ? 523.25 : 659.25;
      const f2 = toneStyle === 'bell' ? 1174.66 : toneStyle === 'soft' ? 659.25 : 880;
      playTone(f1, 0.11, { type: wave, volume: baseVol, delaySec: 0 });
      playTone(f2, 0.16, { type: wave, volume: baseVol, delaySec: 0.09 });
      break;
    }
    case 'poll': {
      playTone(523.25, 0.1, { type: wave, volume: baseVol, delaySec: 0 });
      playTone(659.25, 0.1, { type: wave, volume: baseVol, delaySec: 0.08 });
      playTone(783.99, 0.16, { type: wave, volume: baseVol, delaySec: 0.16 });
      break;
    }
    case 'deadline': {
      playTone(740, 0.14, { type: wave, volume: baseVol, delaySec: 0 });
      playTone(587.33, 0.14, { type: wave, volume: baseVol, delaySec: 0.16 });
      playTone(740, 0.2, { type: wave, volume: baseVol, delaySec: 0.32 });
      break;
    }
    case 'callEnded': {
      playTone(480, 0.12, { type: 'sine', volume: baseVol, delaySec: 0, endFreq: 340 });
      playTone(340, 0.18, { type: 'sine', volume: baseVol * 0.8, delaySec: 0.13, endFreq: 240 });
      break;
    }
    case 'callRingtone': {
      playTone(659.25, 0.22, { type: wave, volume: baseVol, delaySec: 0 });
      playTone(880, 0.26, { type: wave, volume: baseVol, delaySec: 0.24 });
      break;
    }
  }
}

export function startIncomingRingtone(toneStyle: NotificationToneStyle = 'chime') {
  stopIncomingRingtone();
  playNotificationSound('callRingtone', toneStyle);
  ringtoneInterval = setInterval(() => {
    playNotificationSound('callRingtone', toneStyle);
  }, 1800);
}

export function stopIncomingRingtone() {
  if (ringtoneInterval) {
    clearInterval(ringtoneInterval);
    ringtoneInterval = null;
  }
}

export function playTouchSound() {
  playTone(620, 0.032, { type: 'sine', volume: 0.045, endFreq: 420 });
}
