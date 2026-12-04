'use client';

import { DotLottie, DotLottieReact } from '@lottiefiles/dotlottie-react';
import { useEffect, useState } from 'react';

export default function AnimatedLogo({ playing, onReady }: { playing: boolean; onReady?: () => void }) {
  const [player, setPlayer] = useState<DotLottie | null>(null);
  const [data, setData] = useState<ArrayBuffer | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    void fetch('https://cdn.osnaren.com/the-flames/v1/assets/logo.lottie', { signal: controller.signal })
      .then((response) => (response.ok ? response.arrayBuffer() : null))
      .then((asset) => {
        if (asset && !controller.signal.aborted) setData(asset);
      })
      .catch(() => {
        // Keep the static logo when the optional animation cannot be downloaded.
      });
    return () => controller.abort();
  }, []);

  // Report once the animation file has loaded, so the static icon can hand over
  // without a blank frame while the .lottie file is still downloading.
  useEffect(() => {
    if (!player || !onReady) return;
    if (player.isLoaded) {
      onReady();
      return;
    }
    player.addEventListener('load', onReady);
    return () => player.removeEventListener('load', onReady);
  }, [player, onReady]);

  useEffect(() => {
    if (playing) player?.play();
    else player?.pause();
  }, [player, playing]);

  return data ? (
    <DotLottieReact
      data={data}
      autoplay={playing}
      loop
      style={{ width: 32, height: 32 }}
      aria-hidden="true"
      dotLottieRefCallback={setPlayer}
    />
  ) : null;
}
