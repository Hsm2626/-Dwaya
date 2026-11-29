import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from 'expo-audio';

const RING = require('../../assets/sounds/ring.wav');

let current: AudioPlayer | null = null;
let modeSet = false;

async function ensureMode() {
  if (modeSet) return;
  try {
    await setAudioModeAsync({ playsInSilentMode: true, interruptionMode: 'duckOthers' });
  } catch {
    // older devices or web: ignore
  }
  modeSet = true;
}

/** Play a sound once and resolve when it ends (with a safety timeout). */
export async function playOnce(source: number | string, maxMs = 30_000): Promise<void> {
  await ensureMode();
  stopAudio();
  const player = createAudioPlayer(typeof source === 'string' ? { uri: source } : source);
  current = player;
  return new Promise((resolve) => {
    let finished = false;
    const finish = () => {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      sub.remove();
      try {
        player.remove();
      } catch {}
      if (current === player) current = null;
      resolve();
    };
    const sub = player.addListener('playbackStatusUpdate', (st) => {
      if (st.didJustFinish) finish();
    });
    const timer = setTimeout(finish, maxMs);
    try {
      player.play();
    } catch {
      finish();
    }
  });
}

export const playRing = () => playOnce(RING, 6000);

export function stopAudio() {
  if (current) {
    try {
      current.pause();
      current.remove();
    } catch {}
    current = null;
  }
}

export async function setRecordingMode(on: boolean) {
  try {
    await setAudioModeAsync({ playsInSilentMode: true, allowsRecording: on });
  } catch {}
  modeSet = false;
}
