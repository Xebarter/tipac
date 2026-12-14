"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { AppImage as Image } from "@/components/AppImage";
import { motion, AnimatePresence, useReducedMotion } from "framer-motion";
import { ArrowRight, ChevronDown, ChevronLeft, ChevronRight, Images, Ticket } from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { supabase } from "@/lib/supabaseClient";

interface GalleryImage {
  id: string;
  url: string;
  alt?: string;
}

const SLIDE_DURATION_MS = 7000;
const HERO_IMAGE_LIMIT = 8;
const SWIPE_THRESHOLD_PX = 48;
const EASE = [0.22, 1, 0.36, 1] as const;

const PROGRAMS = [
  { label: "Musical Theatre", href: "/programs/musical-theatre" },
  { label: "Theatre Workshops", href: "/programs/theatre-workshops" },
  { label: "Cultural Storytelling", href: "/programs/cultural-storytelling" },
];

function preloadImage(url: string) {
  const img = new window.Image();
  img.src = url;
}

export function Hero() {
  const reduceMotion = useReducedMotion();
  const [currentImageIndex, setCurrentImageIndex] = useState(0);
  const [galleryImages, setGalleryImages] = useState<GalleryImage[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [isPaused, setIsPaused] = useState(false);
  const [isLoadingInitial, setIsLoadingInitial] = useState(true);
  const touchStart = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    let isMounted = true;

    async function fetchGalleryImages() {
      try {
        const { data, error: supabaseError } = await supabase
          .from("gallery_images")
          .select("id, url")
          .order("created_at", { ascending: false })
          .limit(HERO_IMAGE_LIMIT);

        if (supabaseError) throw supabaseError;

        if (isMounted) {
          setGalleryImages(
            (data ?? []).map((img) => ({
              id: img.id,
              url: img.url,
              alt: "TIPAC children performing on stage",
            })),
          );
          setIsLoadingInitial(false);
        }
      } catch (err) {
        if (isMounted) {
          setError("Couldn’t load photos");
          console.error("Error fetching gallery images:", err);
          setIsLoadingInitial(false);
        }
      }
    }

    fetchGalleryImages();
    return () => {
      isMounted = false;
    };
  }, []);

  useEffect(() => {
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    if (!supabaseUrl) return;
    try {
      const origin = new URL(supabaseUrl).origin;
      if (document.querySelector(`link[rel="preconnect"][href="${origin}"]`)) return;
      const link = document.createElement("link");
      link.rel = "preconnect";
      link.href = origin;
      link.crossOrigin = "anonymous";
      document.head.appendChild(link);
    } catch {
      // ignore invalid URL
    }
  }, []);

  const count = galleryImages.length;

  // Warm the cache for the first slides, then neighbours of the active one.
  useEffect(() => {
    galleryImages.slice(0, 3).forEach((img) => preloadImage(img.url));
  }, [galleryImages]);

  useEffect(() => {
    if (count <= 1) return;
    preloadImage(galleryImages[(currentImageIndex + 1) % count].url);
    preloadImage(galleryImages[(currentImageIndex - 1 + count) % count].url);
  }, [currentImageIndex, galleryImages, count]);

  useEffect(() => {
    setCurrentImageIndex(0);
  }, [count]);

  const goToPrevious = useCallback(() => {
    if (count <= 1) return;
    setCurrentImageIndex((prev) => (prev === 0 ? count - 1 : prev - 1));
  }, [count]);

  const goToNext = useCallback(() => {
    if (count <= 1) return;
    setCurrentImageIndex((prev) => (prev + 1) % count);
  }, [count]);

  const onTouchStart = (e: React.TouchEvent) => {
    const t = e.touches[0];
    touchStart.current = t ? { x: t.clientX, y: t.clientY } : null;
    setIsPaused(true);
  };

  const onTouchEnd = (e: React.TouchEvent) => {
    setIsPaused(false);
    const start = touchStart.current;
    touchStart.current = null;
    const t = e.changedTouches[0];
    if (!start || !t || count <= 1) return;
    const dx = t.clientX - start.x;
    const dy = t.clientY - start.y;
    // Ignore vertical scrolls and tiny movements
    if (Math.abs(dx) < SWIPE_THRESHOLD_PX || Math.abs(dx) < Math.abs(dy) * 1.5) return;
    if (dx > 0) goToPrevious();
    else goToNext();
  };

  const scrollToEvents = () => {
    document.getElementById("upcoming-events")?.scrollIntoView({
      behavior: reduceMotion ? "auto" : "smooth",
    });
  };

  const currentImage = galleryImages[currentImageIndex];
  const autoplay = count > 1 && !reduceMotion;

  const fadeUp = (delay: number) => ({
    initial: reduceMotion ? false : { opacity: 0, y: 16 },
    animate: { opacity: 1, y: 0 },
    transition: { duration: 0.7, delay, ease: EASE },
  });

  const indicators =
    count > 1 ? (
        <div className="flex max-w-xs items-center gap-1.5">
          {galleryImages.map((img, index) => {
            const active = index === currentImageIndex;
            const past = index < currentImageIndex;
            return (
              <button
                key={img.id}
                type="button"
                onClick={() => setCurrentImageIndex(index)}
                // Tall transparent hit area, thin visible bar
                className="group flex h-8 flex-1 items-center focus-visible:outline-none"
                aria-label={`Show photo ${index + 1} of ${count}`}
                aria-current={active ? "true" : undefined}
              >
                <span className="relative block h-[3px] w-full overflow-hidden rounded-full bg-white/25 transition-all group-hover:h-1 group-focus-visible:ring-2 group-focus-visible:ring-white/60">
                  <span
                    key={active ? `active-${currentImageIndex}` : "idle"}
                    className={`absolute inset-0 origin-left rounded-full bg-white ${
                      active || past ? "" : "scale-x-0"
                    } ${active && autoplay ? "hero-progress-bar" : ""}`}
                    style={
                      active && autoplay
                        ? {
                            animationDuration: `${SLIDE_DURATION_MS}ms`,
                            animationPlayState: isPaused ? "paused" : "running",
                          }
                        : undefined
                    }
                    onAnimationEnd={active && autoplay ? goToNext : undefined}
                  />
                </span>
              </button>
            );
          })}
        </div>
    ) : null;

  return (
    <section
      className="relative isolate flex flex-col overflow-hidden bg-slate-950 text-white md:min-h-[min(46rem,calc(100svh-5rem))] lg:min-h-[calc(100svh-5rem)]"
      onTouchStart={onTouchStart}
      onTouchEnd={onTouchEnd}
      onTouchCancel={() => setIsPaused(false)}
      onPointerEnter={(e) => e.pointerType === "mouse" && setIsPaused(true)}
      onPointerLeave={(e) => e.pointerType === "mouse" && setIsPaused(false)}
      aria-roledescription="carousel"
      aria-label="TIPAC hero"
    >
      {/* Imagery: its own banner on mobile, full-bleed background from md up */}
      <div className="relative h-[42svh] max-h-[26rem] min-h-[16rem] w-full shrink-0 overflow-hidden md:absolute md:inset-0 md:-z-10 md:h-auto md:max-h-none md:min-h-0">
        {isLoadingInitial && (
          <div className="absolute inset-0 animate-pulse bg-gradient-to-br from-slate-900 via-slate-950 to-rose-950/40" />
        )}

        {!isLoadingInitial && !currentImage && (
          <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_30%_20%,rgba(127,29,29,0.45),transparent_55%),radial-gradient(ellipse_at_80%_80%,rgba(88,28,135,0.4),transparent_50%),linear-gradient(160deg,#0b0b12,#1a0a14_55%,#0b0b12)]" />
        )}

        <AnimatePresence mode="popLayout">
          {currentImage && (
            <motion.div
              key={currentImage.id}
              className="absolute inset-0"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: reduceMotion ? 0 : 0.9, ease: EASE }}
            >
              <motion.div
                className="absolute inset-0 will-change-transform"
                initial={{ scale: reduceMotion ? 1 : 1.07 }}
                animate={{ scale: 1 }}
                transition={{ duration: SLIDE_DURATION_MS / 1000 + 1, ease: "linear" }}
              >
                <Image
                  src={currentImage.url}
                  alt={currentImage.alt || "TIPAC Performance"}
                  fill
                  priority={currentImageIndex === 0}
                  fetchPriority={currentImageIndex === 0 ? "high" : "auto"}
                  className="object-cover object-center"
                  sizes="100vw"
                  quality={75}
                />
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Mobile: photo stays clean, just a short fade into the content panel below */}
        <div className="absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-slate-950 to-transparent md:hidden" />
        {/* md+: readability scrims for text laid over the photo */}
        <div className="absolute inset-0 hidden bg-gradient-to-t from-slate-950/90 via-slate-950/35 to-slate-950/20 md:block" />
        <div className="absolute inset-0 hidden bg-gradient-to-r from-slate-950/70 via-slate-950/20 to-transparent md:block" />
        <div className="absolute inset-0 hidden bg-[radial-gradient(80%_50%_at_20%_100%,rgba(190,24,93,0.22),transparent_70%)] md:block" />

        {/* Mobile slide indicators sit on the photo */}
        {indicators && (
          <div className="absolute inset-x-5 bottom-1 z-10 sm:inset-x-8 md:hidden" aria-live="off">
            {indicators}
          </div>
        )}
      </div>

      {/* Copy: solid panel under the photo on mobile, overlaid from md up */}
      <div className="container mx-auto flex flex-1 flex-col px-5 pb-10 pt-5 sm:px-8 sm:pb-12 md:justify-center md:pb-10 md:pt-16 lg:px-16">
        <div className="flex max-w-2xl flex-col items-start">
          <motion.div
            {...fadeUp(0)}
            className="inline-flex max-w-full items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3 py-1.5 text-[0.6875rem] font-medium uppercase leading-tight tracking-[0.12em] text-white/90 backdrop-blur-md sm:text-xs"
          >
            <span className="relative flex h-2 w-2 shrink-0">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-rose-400/70 motion-reduce:hidden" />
              <span className="relative inline-flex h-2 w-2 rounded-full bg-rose-400" />
            </span>
            <span className="truncate">Theatre Initiative · Uganda</span>
          </motion.div>

          <motion.h1
            {...fadeUp(0.08)}
            className="mt-4 text-[clamp(2.75rem,12.5vw,5.5rem)] font-extrabold leading-[0.98] tracking-tight hero-letter-shadow sm:mt-5"
          >
            <span className="sr-only">TIPAC: </span>
            Learn.
            <br />
            <span className="bg-gradient-to-r from-rose-300 via-fuchsia-300 to-purple-300 bg-clip-text text-transparent [text-shadow:none]">
              Perform.
            </span>
            <br />
            Shine.
          </motion.h1>

          <motion.p
            {...fadeUp(0.16)}
            className="mt-4 max-w-md text-base leading-relaxed text-white/80 sm:mt-5 sm:text-lg"
          >
            Theatre education that grows confident young performers across the Pearl of Africa.
          </motion.p>

          <motion.div
            {...fadeUp(0.24)}
            // Mobile/tablet: CTAs come first, right under the photo and above the text.
            // md+: normal order, below the copy.
            className="order-first mb-5 grid w-full grid-cols-[1.4fr_1fr] gap-2.5 sm:flex sm:w-auto sm:items-center sm:gap-3 md:order-none md:mb-0 md:mt-8"
          >
            <Button
              asChild
              size="lg"
              className="tipac-gradient h-14 w-full touch-manipulation whitespace-nowrap rounded-xl px-4 text-base font-semibold shadow-lg shadow-rose-950/40 [-webkit-tap-highlight-color:transparent] transition-transform active:scale-[0.97] sm:h-[3.25rem] sm:w-auto sm:px-7"
            >
              <Link href="/tickets">
                <Ticket className="!size-5 shrink-0" aria-hidden />
                Buy Tickets
              </Link>
            </Button>
            <Button
              asChild
              size="lg"
              variant="outline"
              className="h-14 w-full touch-manipulation whitespace-nowrap rounded-xl border-white/25 bg-white/10 px-3 text-base font-medium text-white backdrop-blur-md [-webkit-tap-highlight-color:transparent] transition-transform hover:bg-white/20 hover:text-white active:scale-[0.97] active:bg-white/25 sm:h-[3.25rem] sm:w-auto sm:px-7"
            >
              <Link href="/gallery" aria-label="View gallery">
                <Images className="!size-5 shrink-0 max-[360px]:hidden" aria-hidden />
                <span className="sm:hidden">Gallery</span>
                <span className="hidden sm:inline">View Gallery</span>
              </Link>
            </Button>
          </motion.div>

          <motion.nav
            {...fadeUp(0.32)}
            aria-label="Our programs"
            className="mt-6 w-full border-t border-white/10 pt-4 sm:mt-8"
          >
            <p className="mb-2.5 text-[0.6875rem] font-semibold uppercase tracking-[0.14em] text-white/50">
              Our programs
            </p>
            <ul className="flex flex-wrap gap-2">
              {PROGRAMS.map((program) => (
                <li key={program.href}>
                  <Link
                    href={program.href}
                    className="group inline-flex min-h-9 items-center gap-1 rounded-full border border-white/15 bg-white/5 px-3.5 text-[0.8125rem] font-medium text-white/85 transition-colors hover:border-white/30 hover:bg-white/15 hover:text-white active:bg-white/20"
                  >
                    {program.label}
                    <ArrowRight
                      className="h-3.5 w-3.5 -translate-x-0.5 opacity-0 transition-all group-hover:translate-x-0 group-hover:opacity-100 max-sm:hidden"
                      aria-hidden
                    />
                  </Link>
                </li>
              ))}
            </ul>
          </motion.nav>
        </div>
      </div>

      {/* Bottom chrome: slide progress, counter, arrows, scroll cue */}
      <div className="container relative z-10 mx-auto hidden items-center justify-between gap-4 px-5 pb-5 sm:px-8 md:flex lg:px-16">
        <div className="hidden min-w-0 flex-1 md:block" aria-live="off">
          {indicators}
        </div>
        <div className="flex shrink-0 items-center gap-1">
          {count > 1 && (
            <>
              <span className="mr-2 hidden text-xs tabular-nums text-white/60 sm:inline" aria-hidden>
                {String(currentImageIndex + 1).padStart(2, "0")} / {String(count).padStart(2, "0")}
              </span>
              <button
                type="button"
                onClick={goToPrevious}
                className="hidden h-10 w-10 items-center justify-center rounded-full border border-white/15 bg-white/5 text-white/80 backdrop-blur-sm transition-colors hover:bg-white/15 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60 md:inline-flex"
                aria-label="Previous photo"
              >
                <ChevronLeft className="h-5 w-5" />
              </button>
              <button
                type="button"
                onClick={goToNext}
                className="mr-2 hidden h-10 w-10 items-center justify-center rounded-full border border-white/15 bg-white/5 text-white/80 backdrop-blur-sm transition-colors hover:bg-white/15 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60 md:inline-flex"
                aria-label="Next photo"
              >
                <ChevronRight className="h-5 w-5" />
              </button>
            </>
          )}
          <button
            type="button"
            onClick={scrollToEvents}
            className="inline-flex h-10 items-center gap-1.5 rounded-full px-3 text-xs font-medium text-white/70 transition-colors hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60 sm:text-sm"
            aria-label="Scroll to upcoming events"
          >
            <span>Events</span>
            <motion.span
              animate={reduceMotion ? undefined : { y: [0, 3, 0] }}
              transition={{ duration: 1.8, repeat: Number.POSITIVE_INFINITY, ease: "easeInOut" }}
            >
              <ChevronDown className="h-4 w-4" />
            </motion.span>
          </button>
        </div>
      </div>

      {error && (
        <div
          role="status"
          className="absolute left-1/2 top-4 z-20 -translate-x-1/2 rounded-full border border-white/10 bg-black/55 px-3 py-1.5 text-xs text-white/70 backdrop-blur-md"
        >
          {error}
        </div>
      )}
    </section>
  );
}
