import { trackAnalyticsEvent } from '@/lib/analytics';
import { copyShareUrl } from '@lib/share';
import { memo, startTransition, useCallback, useEffect, useEffectEvent, useRef, useState } from 'react';
import toast from 'react-hot-toast';

import SharePopover from '@/components/ui/SharePopover';
import { useGameIntegration } from '@/hooks/useGameIntegration';
import { canShareFiles, downloadBlob } from '@/utils/canvasColor';
import { useAnimationPreferences } from '@hooks/useAnimationPreferences';
import type { FlamesResult, GameStage } from '../../types';

import ResultActionsDock from './ResultActionsDock';
import ResultCardDisplay from './ResultCardDisplay';
import ResultHeroTransition from './ResultHeroTransition';
import { captureResultCardAsImage, shareAsImage } from './resultCard.utils';

interface ResultCardContainerProps {
  result: FlamesResult;
  stage: GameStage;
  name1?: string;
  name2?: string;
  skipHero?: boolean;
  onResultVisible?: () => void;
  onRetry: () => void;
  onNavigateToManual?: () => void;
  onNavigateToStats?: () => void;
}

/**
 * Container component for the Result Card
 * Manages state and actions for the result display and sharing
 * Now includes hero transition for dramatic result reveal
 */
function ResultCardContainer({
  result,
  stage,
  name1,
  name2,
  skipHero = false,
  onResultVisible,
  onRetry,
  onNavigateToManual,
  onNavigateToStats,
}: ResultCardContainerProps) {
  const { shouldAnimate } = useAnimationPreferences();
  const { uiInteraction } = useGameIntegration();
  const resultCardRef = useRef<HTMLDivElement>(null);
  const [isSharePopoverOpen, setIsSharePopoverOpen] = useState(false);
  const capturePending = useRef(false);
  const lastExport = useRef<{ card: HTMLElement; key: string; blob: Blob } | null>(null);
  const [isCapturing, setIsCapturing] = useState(false);

  const playHero = shouldAnimate && !skipHero;
  const [heroTransitionComplete, setHeroTransitionComplete] = useState(!playHero);
  // The card mounts (hidden, animations paused) underneath the hero so React's
  // mount work happens while the compositor-driven hero is on screen. When the
  // hero starts leaving, revealing the card is just a class change.
  const [cardRevealed, setCardRevealed] = useState(!playHero);
  const isVisible = stage === 'result' && result !== null;
  const showHero = isVisible && playHero && !heroTransitionComplete;
  const notifyResultVisible = useEffectEvent(() => onResultVisible?.());

  useEffect(() => {
    if (!isVisible || !cardRevealed) return;
    const frame = requestAnimationFrame(notifyResultVisible);
    return () => cancelAnimationFrame(frame);
  }, [isVisible, cardRevealed]);

  // Mount the (heavier) card a moment after the hero's first paint, inside a
  // transition so React renders it in interruptible slices instead of one long
  // task competing with the hero's opening frames.
  const [cardMounted, setCardMounted] = useState(!playHero);
  useEffect(() => {
    if (cardMounted || !isVisible) return;
    const timer = setTimeout(() => startTransition(() => setCardMounted(true)), 140);
    return () => clearTimeout(timer);
  }, [cardMounted, isVisible]);

  useEffect(() => {
    const card = resultCardRef.current;
    if (!card || !isVisible || !cardRevealed || !cardMounted) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.intersectionRatio < 0.25) return;
        observer.disconnect();
        trackAnalyticsEvent('game_result_view', { game_mode: 'calculator' });
      },
      { threshold: 0.25 }
    );
    observer.observe(card);
    return () => observer.disconnect();
  }, [cardMounted, cardRevealed, isVisible]);

  const handleHeroExitStart = useCallback(() => setCardRevealed(true), []);

  // Handle hero transition completion
  const handleHeroTransitionComplete = useCallback(() => {
    setCardRevealed(true);
    setHeroTransitionComplete(true);
  }, []);

  // Handle native share
  const handleShare = useCallback(async () => {
    if (!result || !name1 || !name2) return;

    const shareData = {
      title: '🔥 FLAMES Game Result 🔥',
      text: `${name1} ❤️ ${name2} = ${result}! Check out your FLAMES result! ✨`,
      url: window.location.href,
    };

    if (navigator.share) {
      try {
        await navigator.share(shareData);
        trackAnalyticsEvent('share', { game_mode: 'calculator', method: 'native', content_type: 'flames_game' });
      } catch (err) {
        // User cancelled or share failed - open popover as fallback
        if ((err as Error).name !== 'AbortError') {
          setIsSharePopoverOpen(true);
        }
      }
    } else {
      setIsSharePopoverOpen(true);
    }
  }, [result, name1, name2]);

  // Handle share as image
  const handleShareAsImage = useCallback(async () => {
    if (!resultCardRef.current || !result) {
      toast.error('Nothing to share');
      return;
    }

    if (capturePending.current) return;
    capturePending.current = true;
    const card = resultCardRef.current;
    setIsCapturing(true);

    try {
      // Allow the busy state to paint before cloning and rasterizing the card,
      // even when the canvas library is already cached.
      await new Promise<void>((resolve) => requestAnimationFrame(() => setTimeout(resolve, 0)));
      if (!card.isConnected) {
        toast.dismiss('capture');
        return;
      }
      // Keep one export in memory only for the lifetime of this result.
      const key = JSON.stringify([
        name1,
        name2,
        result,
        card.clientWidth,
        card.clientHeight,
        document.documentElement.className,
      ]);
      const cached = lastExport.current;
      const reuse = cached?.card === card && cached.key === key;
      if (!reuse) toast.loading('Creating image...', { id: 'capture' });
      const imageBlob = reuse ? cached.blob : await captureResultCardAsImage(card);
      if (!card.isConnected) {
        toast.dismiss('capture');
        return;
      }

      if (!imageBlob) {
        toast.error('Failed to create image', { id: 'capture' });
        return;
      }

      lastExport.current = { card, key, blob: imageBlob };
      // Check if sharing is supported before attempting
      const shareSupported = canShareFiles();
      const shareSuccess = shareSupported ? await shareAsImage(imageBlob, name1, name2, result) : false;

      if (shareSuccess) {
        trackAnalyticsEvent('share', { game_mode: 'calculator', method: 'image', content_type: 'flames_game' });
        uiInteraction('success');
        toast.success('Shared successfully!', { id: 'capture' });
        return;
      }

      // Fallback to download if share fails or unsupported
      const filename = `flames-result-${Date.now()}.png`;
      downloadBlob(imageBlob, filename);
      trackAnalyticsEvent('result_download', { game_mode: 'calculator' });
      uiInteraction('success');
      toast.success(shareSupported ? 'Sharing unavailable, image downloaded!' : 'Image downloaded!', {
        id: 'capture',
      });
    } catch (error) {
      console.error('Share as image failed:', error);
      uiInteraction('error');
      toast.error('Failed to create image. Try again.', { id: 'capture' });
    } finally {
      capturePending.current = false;
      setIsCapturing(false);
    }
  }, [result, name1, name2, uiInteraction]);

  // Handle copy link
  const handleCopyLink = useCallback(async () => {
    try {
      if (!name1 || !name2) {
        await navigator.clipboard.writeText(window.location.href);
      } else {
        await copyShareUrl(name1, name2);
      }
      trackAnalyticsEvent('share', { game_mode: 'calculator', method: 'clipboard', content_type: 'flames_game' });
      toast.success('Link copied to clipboard!', { icon: '🔗', duration: 2000 });
    } catch {
      uiInteraction('error');
      toast.error('Failed to copy link');
    }
  }, [name1, name2, uiInteraction]);

  // Share popover data
  const shareData = {
    name1: name1 || '',
    name2: name2 || '',
    result: result,
    resultText: result || '',
  };

  if (!isVisible || !result) return null;

  return (
    <div
      data-inp-area="result"
      className={`flex flex-col items-center ${cardRevealed ? '' : 'result-pending'}`}
      aria-hidden={cardRevealed ? undefined : true}
    >
      {showHero && (
        <ResultHeroTransition
          result={result}
          onExitStart={handleHeroExitStart}
          onTransitionComplete={handleHeroTransitionComplete}
        />
      )}

      {cardMounted && (
        <>
          {/* Result Card Display */}
          <ResultCardDisplay ref={resultCardRef} result={result} stage={stage} name1={name1} name2={name2} />

          {/* Actions Dock */}
          <ResultActionsDock
            isVisible={isVisible}
            isCapturing={isCapturing}
            onRetry={onRetry}
            onShare={handleShare}
            onShareAsImage={handleShareAsImage}
            onCopyLink={handleCopyLink}
            onNavigateToManual={onNavigateToManual}
            onNavigateToStats={onNavigateToStats}
          />

          {/* Share Popover */}
          <SharePopover
            isOpen={isSharePopoverOpen}
            onClose={() => setIsSharePopoverOpen(false)}
            resultCardRef={resultCardRef}
            shareData={shareData}
            onShareAsImage={handleShareAsImage}
            isCapturingImage={isCapturing}
          />
        </>
      )}
    </div>
  );
}

export default memo(ResultCardContainer);
