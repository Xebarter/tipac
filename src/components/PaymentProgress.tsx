"use client";

import { useEffect, useId, useRef, useState } from "react";

export type PaymentStage = "waiting" | "verifying" | "preparing" | "done";

// Each stage eases towards `to` (never quite reaching it) so the ring always
// looks alive, and jumps forward to `from` whenever a new stage starts.
const STAGE_CONFIG: Record<PaymentStage, { from: number; to: number; tau: number }> = {
  waiting: { from: 0, to: 62, tau: 22000 },
  verifying: { from: 20, to: 78, tau: 7000 },
  preparing: { from: 78, to: 98, tau: 2200 },
  done: { from: 100, to: 100, tau: 140 },
};

const STAGE_INDEX: Record<PaymentStage, number> = {
  waiting: 0,
  verifying: 1,
  preparing: 2,
  done: 3,
};

/**
 * Returns a smoothly animated 0-100 value for the given payment stage.
 * The value never decreases.
 */
export function usePaymentProgress(stage: PaymentStage, active = true): number {
  const [value, setValue] = useState(0);
  const valueRef = useRef(0);
  const stageRef = useRef<PaymentStage>(stage);

  useEffect(() => {
    stageRef.current = stage;
    const { from } = STAGE_CONFIG[stage];
    if (valueRef.current < from) {
      valueRef.current = from;
      setValue(from);
    }
  }, [stage]);

  useEffect(() => {
    if (!active) return;
    let raf = 0;
    let last = performance.now();

    const tick = (now: number) => {
      const dt = Math.min(now - last, 100);
      last = now;
      const { to, tau } = STAGE_CONFIG[stageRef.current];
      const current = valueRef.current;
      let next = current + (to - current) * (1 - Math.exp(-dt / tau));
      if (stageRef.current === "done" && next > 99.6) next = 100;
      if (next > current) {
        valueRef.current = next;
        setValue(next);
      }
      raf = requestAnimationFrame(tick);
    };

    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [active]);

  return value;
}

interface PaymentProgressProps {
  stage: PaymentStage;
  /** Heading shown under the ring. Defaults to a sensible title per stage. */
  title?: string;
  /** Sub text under the heading. Defaults to a sensible message per stage. */
  subtitle?: React.ReactNode;
  /** "dark" for dark backgrounds, "light" for white modals. */
  theme?: "dark" | "light";
  /** Labels of the 3 steps shown below the ring. */
  steps?: [string, string, string];
  className?: string;
}

const DEFAULT_TITLES: Record<PaymentStage, string> = {
  waiting: "Approve on your phone",
  verifying: "Confirming your payment",
  preparing: "Preparing your ticket",
  done: "All set!",
};

const DEFAULT_SUBTITLES: Record<PaymentStage, string> = {
  waiting: "Enter your Mobile Money PIN to continue.",
  verifying: "Hang tight, this only takes a few seconds.",
  preparing: "Generating your ticket and QR code.",
  done: "Your ticket is ready.",
};

export default function PaymentProgress({
  stage,
  title,
  subtitle,
  theme = "dark",
  steps = ["Approve payment", "Confirm payment", "Prepare ticket"],
  className = "",
}: PaymentProgressProps) {
  const gradientId = useId().replace(/:/g, "");
  const progress = usePaymentProgress(stage);
  const percent = Math.min(100, Math.round(progress));

  const size = 176;
  const stroke = 10;
  const radius = (size - stroke) / 2 - 4;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference * (1 - progress / 100);
  const activeStep = STAGE_INDEX[stage];
  const isLight = theme === "light";

  const trackColor = isLight ? "rgba(17,24,39,0.08)" : "rgba(255,255,255,0.10)";
  const titleClass = isLight ? "text-gray-900" : "text-white";
  const subtitleClass = isLight ? "text-gray-600" : "text-gray-400";
  const percentClass = isLight ? "text-gray-900" : "text-white";
  const percentSignClass = isLight ? "text-gray-500" : "text-gray-400";

  return (
    <div
      className={`flex flex-col items-center ${className}`}
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={percent}
      aria-label={title || DEFAULT_TITLES[stage]}
    >
      <div
        className="relative"
        style={{ width: size, height: size }}
      >
        {/* soft glow */}
        <div
          className="absolute inset-3 rounded-full blur-2xl opacity-40"
          style={{
            background: isLight
              ? "radial-gradient(circle, rgba(168,85,247,0.55), rgba(59,130,246,0.25) 70%, transparent)"
              : "radial-gradient(circle, rgba(139,92,246,0.7), rgba(59,130,246,0.35) 70%, transparent)",
          }}
        />

        {/* slowly rotating dashed halo */}
        <svg
          className="absolute inset-0 animate-[spin_14s_linear_infinite]"
          width={size}
          height={size}
          viewBox={`0 0 ${size} ${size}`}
          aria-hidden="true"
        >
          <circle
            cx={size / 2}
            cy={size / 2}
            r={size / 2 - 1.5}
            fill="none"
            stroke={isLight ? "rgba(139,92,246,0.25)" : "rgba(255,255,255,0.16)"}
            strokeWidth="1"
            strokeDasharray="2 7"
            strokeLinecap="round"
          />
        </svg>

        {/* progress ring */}
        <svg
          className="absolute inset-0 -rotate-90"
          width={size}
          height={size}
          viewBox={`0 0 ${size} ${size}`}
          aria-hidden="true"
        >
          <defs>
            <linearGradient id={gradientId} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#a855f7" />
              <stop offset="55%" stopColor="#6366f1" />
              <stop offset="100%" stopColor="#38bdf8" />
            </linearGradient>
          </defs>
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke={trackColor}
            strokeWidth={stroke}
          />
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke={`url(#${gradientId})`}
            strokeWidth={stroke}
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={offset}
          />
        </svg>

        {/* percentage */}
        <div className="absolute inset-0 flex items-center justify-center">
          {stage === "done" && percent >= 100 ? (
            <svg
              className="h-16 w-16 text-green-400 animate-in zoom-in-50 duration-300"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
              aria-hidden="true"
            >
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M5 13l4 4L19 7" />
            </svg>
          ) : (
            <div className={`flex items-baseline font-bold tabular-nums ${percentClass}`}>
              <span className="text-5xl leading-none">{percent}</span>
              <span className={`ml-0.5 text-xl font-semibold ${percentSignClass}`}>%</span>
            </div>
          )}
        </div>
      </div>

      <h2 className={`mt-6 text-xl sm:text-2xl font-semibold ${titleClass}`}>
        {title || DEFAULT_TITLES[stage]}
      </h2>
      <p className={`mt-1.5 max-w-xs text-sm sm:text-base leading-relaxed ${subtitleClass}`}>
        {subtitle || DEFAULT_SUBTITLES[stage]}
      </p>

      {/* step indicators */}
      <ol className="mt-6 flex w-full max-w-xs items-start justify-between gap-2">
        {steps.map((label, i) => {
          const complete = activeStep > i;
          const current = activeStep === i;
          return (
            <li key={label} className="flex flex-1 flex-col items-center text-center">
              <span
                className={`flex h-7 w-7 items-center justify-center rounded-full border text-xs font-semibold transition-all duration-500 ${
                  complete
                    ? "border-transparent bg-gradient-to-br from-purple-500 to-blue-500 text-white"
                    : current
                    ? isLight
                      ? "border-purple-500 text-purple-600 ring-4 ring-purple-500/15"
                      : "border-purple-400 text-purple-300 ring-4 ring-purple-400/20"
                    : isLight
                    ? "border-gray-300 text-gray-400"
                    : "border-white/20 text-gray-500"
                }`}
              >
                {complete ? (
                  <svg className="h-3.5 w-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="3" d="M5 13l4 4L19 7" />
                  </svg>
                ) : (
                  i + 1
                )}
              </span>
              <span
                className={`mt-2 text-[11px] leading-tight transition-colors duration-500 ${
                  complete || current
                    ? isLight
                      ? "text-gray-800"
                      : "text-gray-200"
                    : isLight
                    ? "text-gray-400"
                    : "text-gray-500"
                }`}
              >
                {label}
              </span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
