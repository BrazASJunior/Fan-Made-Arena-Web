import { resolveAssetUrl } from './assets';

const SOUND_FILES = {
  major: 'assets/sounds/effects/major.wav',
  mid: 'assets/sounds/effects/mid.wav',
  minor: 'assets/sounds/effects/minor.wav',
  pop: 'assets/sounds/effects/Pop.mp3',
  win: 'assets/sounds/effects/win.mp3',
  cancel: 'assets/sounds/effects/cancel.mp3',
} as const;

export type SoundKey = keyof typeof SOUND_FILES;

let muted = false;

export function isSfxMuted(): boolean {
  return muted;
}

export function setSfxMuted(value: boolean): void {
  muted = value;
}

export function playSfx(key: SoundKey): void {
  if (muted || typeof Audio === 'undefined') return;
  try {
    const audio = new Audio(resolveAssetUrl(SOUND_FILES[key]));
    audio.volume = 0.35;
    void audio.play().catch(() => {
      // Ignore autoplay restrictions before first interaction
    });
  } catch {
    // Ignore missing audio support in test env
  }
}
