import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, RotateCw, Ticket, Volume2, VolumeX } from 'lucide-react';
import { RewardItem } from '../types/journey';
import { playTickSound } from '../utils/sound';

interface RewardWheelProps {
  rewards: RewardItem[];
  availableSpins: number;
  ticketsFromStickers: number;
  ticketsFromWeight: number;
  spinsUsed: number;
  totalStickers: number;
  soundEnabled: boolean;
  readOnly?: boolean;
  onToggleSound: () => void;
  onConsumeSpin: () => void;
  onWinReward: (reward: RewardItem) => void;
}

const TWO_PI = Math.PI * 2;

function easeOutQuart(t: number): number {
  return 1 - Math.pow(1 - t, 4);
}

function truncateLabel(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let trimmed = text;
  while (trimmed.length > 3 && ctx.measureText(`${trimmed}…`).width > maxWidth) {
    trimmed = trimmed.slice(0, -1);
  }
  return `${trimmed}…`;
}

export const RewardWheel: React.FC<RewardWheelProps> = ({
  rewards,
  availableSpins,
  ticketsFromStickers,
  ticketsFromWeight,
  spinsUsed,
  totalStickers,
  soundEnabled,
  readOnly = false,
  onToggleSound,
  onConsumeSpin,
  onWinReward,
}) => {
  const activeRewards = useMemo(() => rewards.filter((r) => r.active), [rewards]);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const rotationRef = useRef<number>(-Math.PI / 2);
  const animFrameRef = useRef<number | null>(null);
  const [isSpinning, setIsSpinning] = useState(false);
  const [pointerBounce, setPointerBounce] = useState(false);

  const drawWheel = useCallback(
    (rotation: number) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const dpr = window.devicePixelRatio || 1;
      const displaySize = 340;
      if (canvas.width !== displaySize * dpr || canvas.height !== displaySize * dpr) {
        canvas.width = displaySize * dpr;
        canvas.height = displaySize * dpr;
      }

      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, displaySize, displaySize);

      const cx = displaySize / 2;
      const cy = displaySize / 2;
      const outerRadius = displaySize / 2 - 10;
      const wheelRadius = outerRadius - 10;

      // Outer bezel ring
      ctx.beginPath();
      ctx.arc(cx, cy, outerRadius, 0, TWO_PI);
      ctx.fillStyle = '#0F172A';
      ctx.fill();

      if (activeRewards.length === 0) {
        ctx.beginPath();
        ctx.arc(cx, cy, wheelRadius, 0, TWO_PI);
        ctx.fillStyle = '#E2E8F0';
        ctx.fill();
        ctx.fillStyle = '#475569';
        ctx.font = '600 14px "Plus Jakarta Sans", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('Activate at least 1 reward', cx, cy);
        ctx.restore();
        return;
      }

      const sliceAngle = TWO_PI / activeRewards.length;

      // Draw wedges
      activeRewards.forEach((reward, idx) => {
        const startAngle = rotation + idx * sliceAngle;
        const endAngle = startAngle + sliceAngle;

        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.arc(cx, cy, wheelRadius, startAngle, endAngle);
        ctx.closePath();
        ctx.fillStyle = reward.color;
        ctx.fill();

        // Crisp white separator
        ctx.lineWidth = 2;
        ctx.strokeStyle = '#FFFFFF';
        ctx.stroke();

        // Radial label
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(startAngle + sliceAngle / 2);
        ctx.textAlign = 'right';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = '#FFFFFF';
        ctx.font = '600 12.5px "DM Sans", sans-serif';
        ctx.shadowColor = 'rgba(0, 0, 0, 0.25)';
        ctx.shadowBlur = 2;

        const maxTextWidth = wheelRadius - 46;
        const label = truncateLabel(ctx, reward.title, maxTextWidth);
        ctx.fillText(label, wheelRadius - 18, 0);
        ctx.restore();
      });

      // Perimeter peg dots on dark rim
      const pegCount = Math.max(activeRewards.length, 12);
      const pegAngle = TWO_PI / pegCount;
      for (let i = 0; i < pegCount; i++) {
        const angle = rotation + i * pegAngle;
        const px = cx + Math.cos(angle) * (outerRadius - 5);
        const py = cy + Math.sin(angle) * (outerRadius - 5);
        ctx.beginPath();
        ctx.arc(px, py, 2.2, 0, TWO_PI);
        ctx.fillStyle = '#F8FAFC';
        ctx.fill();
      }

      // Center hub cap
      ctx.beginPath();
      ctx.arc(cx, cy, 26, 0, TWO_PI);
      ctx.fillStyle = '#FFFFFF';
      ctx.fill();
      ctx.lineWidth = 4;
      ctx.strokeStyle = '#0F172A';
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(cx, cy, 9, 0, TWO_PI);
      ctx.fillStyle = '#EA580C';
      ctx.fill();

      ctx.restore();
    },
    [activeRewards]
  );

  useEffect(() => {
    drawWheel(rotationRef.current);
  }, [drawWheel]);

  useEffect(() => {
    return () => {
      if (animFrameRef.current !== null) {
        cancelAnimationFrame(animFrameRef.current);
      }
    };
  }, []);

  const handleSpin = () => {
    if (readOnly || isSpinning || availableSpins <= 0 || activeRewards.length === 0) return;

    onConsumeSpin();
    setIsSpinning(true);

    const winningIndex = Math.floor(Math.random() * activeRewards.length);
    const winningReward = activeRewards[winningIndex];
    const sliceAngle = TWO_PI / activeRewards.length;

    // Slight natural random offset within the middle 60% of the slice
    const jitter = (Math.random() - 0.5) * 0.55;
    const desiredAngle = -Math.PI / 2 - (winningIndex + 0.5 + jitter) * sliceAngle;

    const currentRot = rotationRef.current;
    const currentMod = ((currentRot % TWO_PI) + TWO_PI) % TWO_PI;
    const desiredMod = ((desiredAngle % TWO_PI) + TWO_PI) % TWO_PI;
    let delta = desiredMod - currentMod;
    if (delta <= 0) delta += TWO_PI;

    const extraTurns = (5 + Math.floor(Math.random() * 3)) * TWO_PI;
    const targetRot = currentRot + extraTurns + delta;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const duration = prefersReducedMotion ? 300 : 4400;
    const startTime = performance.now();
    let lastTickSegment = Math.floor((currentRot + Math.PI / 2) / sliceAngle);

    const animate = (now: number) => {
      const elapsed = now - startTime;
      const progress = Math.min(1, elapsed / duration);
      const eased = easeOutQuart(progress);
      const nextRot = currentRot + (targetRot - currentRot) * eased;

      rotationRef.current = nextRot;
      drawWheel(nextRot);

      const currentTickSegment = Math.floor((nextRot + Math.PI / 2) / sliceAngle);
      if (currentTickSegment !== lastTickSegment) {
        lastTickSegment = currentTickSegment;
        playTickSound(soundEnabled);
        setPointerBounce(true);
        window.setTimeout(() => setPointerBounce(false), 70);
      }

      if (progress < 1) {
        animFrameRef.current = requestAnimationFrame(animate);
      } else {
        setIsSpinning(false);
        onWinReward(winningReward);
      }
    };

    animFrameRef.current = requestAnimationFrame(animate);
  };

  const canSpin = !readOnly && !isSpinning && availableSpins > 0 && activeRewards.length > 0;

  return (
    <section
      id="reward-wheel"
      className="bg-white border border-slate-200 rounded-2xl p-6 space-y-5"
    >
      {/* Header & Available Spins Highlight */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 font-medium">
            <span>{activeRewards.length} active prizes</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono-num">
              Stickers: {ticketsFromStickers} · Weight: {ticketsFromWeight} · Used: {spinsUsed}
            </span>
          </div>
          <h2 className="text-xl font-bold text-slate-900 tracking-tight mt-1">
            Reward Wheel
          </h2>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onToggleSound}
            aria-label={soundEnabled ? 'Mute wheel sound' : 'Enable wheel sound'}
            title={soundEnabled ? 'Sound On' : 'Sound Off'}
            className="p-2 text-slate-600 bg-slate-100 rounded-xl hover:bg-slate-200 transition-colors cursor-pointer"
          >
            {soundEnabled ? (
              <Volume2 className="w-4 h-4" aria-hidden="true" />
            ) : (
              <VolumeX className="w-4 h-4 text-slate-400" aria-hidden="true" />
            )}
          </button>

          <div
            className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-xl border font-semibold text-sm ${
              availableSpins > 0
                ? 'bg-orange-50 border-orange-200 text-orange-700'
                : 'bg-slate-50 border-slate-200 text-slate-500'
            }`}
          >
            <Ticket className="w-4 h-4" aria-hidden="true" />
            <span className="font-mono-num">{availableSpins}</span>
            <span>{availableSpins === 1 ? 'Spin' : 'Spins'}</span>
          </div>
        </div>
      </div>

      {/* Wheel Canvas Stage */}
      <div className="flex flex-col items-center justify-center py-2">
        <div className="relative flex items-center justify-center">
          {/* Top Pointer Needle */}
          <div
            className={`absolute -top-3 left-1/2 -translate-x-1/2 z-10 transition-transform duration-75 ${
              pointerBounce ? '-rotate-12 scale-105' : 'rotate-0'
            }`}
            aria-hidden="true"
          >
            <svg width="32" height="34" viewBox="0 0 32 34" fill="none">
              <path
                d="M16 32L4 8C2.8 5.6 4.5 2 7.5 2H24.5C27.5 2 29.2 5.6 28 8L16 32Z"
                fill="#EA580C"
                stroke="#FFFFFF"
                strokeWidth="2.5"
              />
              <circle cx="16" cy="9" r="3" fill="#FFFFFF" />
            </svg>
          </div>

          <canvas
            ref={canvasRef}
            style={{ width: 340, height: 340 }}
            className="max-w-full h-auto block drop-shadow-sm"
            aria-label="Interactive reward wheel"
          />
        </div>

        {/* Spin Action Button */}
        <div className="mt-5 w-full max-w-xs space-y-2 text-center">
          <button
            type="button"
            onClick={handleSpin}
            disabled={!canSpin}
            className={`w-full inline-flex items-center justify-center gap-2.5 px-6 py-3.5 text-base font-bold rounded-xl transition-all whitespace-nowrap ${
              canSpin
                ? 'bg-orange-600 text-white hover:bg-orange-700 active:scale-[0.98] shadow-sm cursor-pointer'
                : 'bg-slate-100 text-slate-400 border border-slate-200 cursor-not-allowed'
            }`}
          >
            <RotateCw
              className={`w-5 h-5 ${isSpinning ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            {isSpinning
              ? 'Spinning...'
              : readOnly
                ? 'Viewer Mode (Spin Locked)'
                : availableSpins > 0
                  ? 'SPIN THE WHEEL'
                  : 'No Spins Available'}
          </button>

          {spinsUsed > ticketsFromStickers + ticketsFromWeight ? (
            <div className="mt-2 p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-xs flex items-start gap-2 text-left">
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" aria-hidden="true" />
              <span>
                Available spins adjusted to <span className="font-mono-num font-bold">0</span>{' '}
                because <span className="font-mono-num font-semibold">{spinsUsed}</span> used{' '}
                {spinsUsed === 1 ? 'ticket exceeds' : 'tickets exceed'}{' '}
                <span className="font-mono-num font-semibold">
                  {ticketsFromStickers + ticketsFromWeight}
                </span>{' '}
                currently earned. Earn{' '}
                <span className="font-mono-num font-bold">
                  {15 - (totalStickers % 15)}
                </span>{' '}
                more stickers or cross the next weight threshold.
              </span>
            </div>
          ) : (
            availableSpins === 0 &&
            !isSpinning && (
              <p className="text-xs text-slate-500">
                Earn spin tickets every 15 stickers or when weight drops below a 1.0 kg threshold.
              </p>
            )
          )}
        </div>
      </div>
    </section>
  );
};
