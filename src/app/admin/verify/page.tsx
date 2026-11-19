"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Scanner } from "@yudiel/react-qr-scanner";
import {
  Camera,
  CameraOff,
  CheckCircle2,
  Keyboard,
  Loader2,
  ScanLine,
  ShieldAlert,
  X,
  XCircle,
} from "lucide-react";

type VerifyResult = {
  valid: boolean;
  message: string;
  ticket?: {
    id: string;
    used?: boolean;
    buyer_name?: string | null;
    buyer_phone?: string | null;
    purchase_channel?: string | null;
    event?: {
      title?: string | null;
      date?: string | null;
      location?: string | null;
    };
  };
};

export default function TicketScannerPage() {
  const [result, setResult] = useState<VerifyResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [ticketId, setTicketId] = useState("");
  const [scanning, setScanning] = useState(true);
  const [busy, setBusy] = useState(false);
  const [marking, setMarking] = useState(false);
  const [showManual, setShowManual] = useState(false);
  const [flash, setFlash] = useState<"ok" | "bad" | null>(null);
  const cooldownRef = useRef(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    // Prefer camera on entry for door staff
    setScanning(true);
  }, []);

  const vibrate = (pattern: number | number[]) => {
    try {
      if (typeof navigator !== "undefined" && navigator.vibrate) {
        navigator.vibrate(pattern);
      }
    } catch {
      /* ignore */
    }
  };

  const extractTicketId = (rawValue: string) => {
    if (!rawValue?.trim()) {
      return { error: "Enter a ticket ID" } as const;
    }

    let value = rawValue.trim();
    try {
      value = decodeURIComponent(value);
    } catch {
      /* keep raw */
    }

    const trimmed = value.trim();
    const tryParseJson = (input: string) => {
      try {
        return JSON.parse(input);
      } catch {
        return null;
      }
    };

    const parsedJson =
      trimmed.startsWith("{") && trimmed.endsWith("}") ? tryParseJson(trimmed) : null;

    if (parsedJson && typeof parsedJson === "object") {
      const fromJson =
        (parsedJson as Record<string, unknown>).ticket_id ??
        (parsedJson as Record<string, unknown>).id;
      if (typeof fromJson === "string" && fromJson.trim()) {
        return { ticketId: fromJson.trim() } as const;
      }
    }

    if (trimmed.includes("ticket_id")) {
      const match = trimmed.match(/["']?ticket[_-]?id["'\s:=]+([0-9a-fA-F-]{8,})/i);
      if (match?.[1]) return { ticketId: match[1] } as const;

      try {
        const fromParams = new URLSearchParams(trimmed).get("ticket_id");
        if (fromParams?.trim()) return { ticketId: fromParams.trim() } as const;
      } catch {
        /* ignore */
      }
    }

    const sanitized = trimmed.replace(/^"|"$/g, "");
    if (!sanitized) return { error: "Couldn’t read ticket from QR" } as const;
    return { ticketId: sanitized } as const;
  };

  const verifyTicket = useCallback(async (id: string) => {
    if (busy || cooldownRef.current) return;

    const { ticketId: normalizedId, error: extractionError } = extractTicketId(id);
    if (extractionError) {
      setError(extractionError);
      setFlash("bad");
      vibrate(80);
      return;
    }

    try {
      setBusy(true);
      setError(null);
      cooldownRef.current = true;

      const response = await fetch(`/api/tickets/verify/${encodeURIComponent(normalizedId)}`);
      const data = (await response.json()) as VerifyResult;
      setResult(data);
      setScanning(false);

      const isAdmitReady = data.valid && data.ticket && !data.ticket.used;
      setFlash(isAdmitReady ? "ok" : "bad");
      vibrate(isAdmitReady ? [30, 40, 30] : [120, 60, 120]);
    } catch (err) {
      console.error(err);
      setError("Verification failed. Try again.");
      setFlash("bad");
      vibrate(120);
    } finally {
      setBusy(false);
      setTimeout(() => {
        cooldownRef.current = false;
      }, 900);
      setTimeout(() => setFlash(null), 700);
    }
  }, [busy]);

  const handleScan = (detectedCodes: { rawValue: string }[]) => {
    if (!detectedCodes?.length || busy || cooldownRef.current || result) return;
    const data = detectedCodes[0]?.rawValue;
    if (data) verifyTicket(data);
  };

  const markAsUsed = async () => {
    if (!result?.ticket?.id || marking) return false;

    try {
      setMarking(true);
      setError(null);
      const response = await fetch(`/api/tickets/verify/${result.ticket.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ used: true }),
      });
      const data = await response.json();

      if (data.valid || response.ok) {
        setResult({
          ...result,
          valid: true,
          message: "Admitted",
          ticket: { ...result.ticket, used: true },
        });
        setFlash("ok");
        vibrate([40, 30, 40, 30, 40]);
        setTimeout(() => {
          setResult(null);
          setScanning(true);
          setFlash(null);
        }, 900);
        return true;
      }

      setError(data.message || "Couldn’t mark as used");
      setFlash("bad");
      return false;
    } catch (err) {
      console.error(err);
      setError("Couldn’t mark as used");
      setFlash("bad");
      return false;
    } finally {
      setMarking(false);
    }
  };

  const scanNext = () => {
    setResult(null);
    setError(null);
    setTicketId("");
    setShowManual(false);
    setScanning(true);
  };

  const canAdmit = Boolean(result?.valid && result.ticket && !result.ticket.used);
  const alreadyUsed = Boolean(result?.ticket?.used);
  const eventTitle = result?.ticket?.event?.title || "Event ticket";

  return (
    <div className="relative mx-auto max-w-lg space-y-3 sm:space-y-4">
      {/* Flash overlay for instant feedback */}
      {flash && (
        <div
          className={`pointer-events-none fixed inset-0 z-[60] transition-opacity duration-300 ${
            flash === "ok" ? "bg-emerald-500/25" : "bg-rose-500/30"
          }`}
          aria-hidden
        />
      )}

      <div className="flex items-end justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-xl font-bold tracking-tight text-gray-900 sm:text-2xl">Verify Ticket</h1>
          <p className="mt-0.5 text-sm text-gray-500">Scan QR · Admit · Scan next</p>
        </div>
        <button
          type="button"
          onClick={() => {
            setShowManual((v) => !v);
            setTimeout(() => inputRef.current?.focus(), 50);
          }}
          className="inline-flex h-11 items-center gap-1.5 rounded-full border border-gray-200 bg-white px-3.5 text-sm font-semibold text-gray-700 shadow-sm active:scale-[0.98]"
        >
          <Keyboard className="h-4 w-4" />
          Manual
        </button>
      </div>

      {/* Camera / idle */}
      <div className="overflow-hidden rounded-2xl border border-gray-200 bg-slate-950 shadow-lg">
        <div className="relative aspect-[3/4] max-h-[min(62dvh,560px)] w-full sm:aspect-video sm:max-h-none">
          {scanning && !result ? (
            <>
              <Scanner
                onScan={handleScan}
                onError={(err) => {
                  console.error(err);
                  setError("Camera error. Use Manual entry or allow camera access.");
                  setScanning(false);
                }}
                constraints={{ facingMode: "environment" }}
                styles={{
                  container: { width: "100%", height: "100%" },
                  video: { objectFit: "cover", width: "100%", height: "100%" },
                }}
                components={{ finder: false }}
              />
              {/* Viewfinder frame */}
              <div className="pointer-events-none absolute inset-0 flex items-center justify-center p-8">
                <div className="relative h-48 w-48 rounded-2xl border-2 border-white/80 shadow-[0_0_0_9999px_rgba(0,0,0,0.35)] sm:h-56 sm:w-56">
                  <span className="absolute -left-0.5 -top-0.5 h-6 w-6 rounded-tl-xl border-l-4 border-t-4 border-emerald-400" />
                  <span className="absolute -right-0.5 -top-0.5 h-6 w-6 rounded-tr-xl border-r-4 border-t-4 border-emerald-400" />
                  <span className="absolute -bottom-0.5 -left-0.5 h-6 w-6 rounded-bl-xl border-b-4 border-l-4 border-emerald-400" />
                  <span className="absolute -bottom-0.5 -right-0.5 h-6 w-6 rounded-br-xl border-b-4 border-r-4 border-emerald-400" />
                  <ScanLine className="absolute inset-x-3 top-1/2 h-5 w-auto -translate-y-1/2 text-emerald-300/80" />
                </div>
              </div>
              <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/70 to-transparent px-4 pb-4 pt-10 text-center">
                <p className="text-sm font-medium text-white">
                  {busy ? "Checking…" : "Hold QR inside the frame"}
                </p>
              </div>
            </>
          ) : (
            <div className="flex h-full min-h-[280px] flex-col items-center justify-center gap-4 bg-gradient-to-b from-slate-900 to-slate-950 px-6 text-center">
              <div className="flex h-16 w-16 items-center justify-center rounded-full bg-white/10">
                <Camera className="h-8 w-8 text-white/80" />
              </div>
              <div>
                <p className="text-base font-semibold text-white">Camera paused</p>
                <p className="mt-1 text-sm text-white/60">Start scanning when you’re ready</p>
              </div>
              <button
                type="button"
                onClick={scanNext}
                className="inline-flex h-12 items-center gap-2 rounded-xl bg-emerald-500 px-5 text-base font-bold text-white shadow-lg shadow-emerald-500/30 active:scale-[0.98]"
              >
                <Camera className="h-5 w-5" />
                Start scanner
              </button>
            </div>
          )}

          {busy && (
            <div className="absolute inset-0 z-10 flex items-center justify-center bg-black/40">
              <Loader2 className="h-10 w-10 animate-spin text-white" />
            </div>
          )}
        </div>

        <div className="flex gap-2 border-t border-white/10 bg-slate-900 p-3">
          <button
            type="button"
            onClick={() => {
              if (scanning) {
                setScanning(false);
              } else {
                setResult(null);
                setError(null);
                setScanning(true);
              }
            }}
            className="inline-flex h-12 flex-1 items-center justify-center gap-2 rounded-xl bg-white/10 text-sm font-semibold text-white active:scale-[0.98]"
          >
            {scanning && !result ? (
              <>
                <CameraOff className="h-4 w-4" /> Stop
              </>
            ) : (
              <>
                <Camera className="h-4 w-4" /> Scan
              </>
            )}
          </button>
        </div>
      </div>

      {/* Manual entry (collapsed by default) */}
      {showManual && (
        <form
          className="rounded-2xl border border-gray-200 bg-white p-3 shadow-sm"
          onSubmit={(e) => {
            e.preventDefault();
            verifyTicket(ticketId);
          }}
        >
          <label htmlFor="ticket-id" className="mb-2 block text-sm font-semibold text-gray-800">
            Ticket ID
          </label>
          <div className="flex gap-2">
            <input
              ref={inputRef}
              id="ticket-id"
              type="text"
              inputMode="text"
              autoComplete="off"
              autoCapitalize="off"
              autoCorrect="off"
              value={ticketId}
              onChange={(e) => setTicketId(e.target.value)}
              placeholder="Paste or type ID"
              className="h-12 min-w-0 flex-1 rounded-xl border border-gray-300 bg-white px-3 text-base text-gray-900 outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/30"
            />
            <button
              type="submit"
              disabled={busy || !ticketId.trim()}
              className="h-12 shrink-0 rounded-xl bg-emerald-600 px-4 text-sm font-bold text-white disabled:opacity-50 active:scale-[0.98]"
            >
              Check
            </button>
          </div>
        </form>
      )}

      {error && !result && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-3 text-sm font-medium text-rose-700">
          {error}
        </div>
      )}

      {/* Result sheet */}
      {result && (
        <div className="fixed inset-x-0 bottom-0 z-[55] lg:static lg:z-auto">
          <div className="mx-auto max-w-lg rounded-t-3xl border border-gray-200 bg-white p-4 shadow-[0_-12px_40px_rgba(15,23,42,0.18)] pb-[max(1rem,env(safe-area-inset-bottom))] lg:rounded-2xl lg:pb-4 lg:shadow-sm">
            <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-gray-200 lg:hidden" aria-hidden />

            <div className="mb-3 flex items-start justify-between gap-3">
              <div className="flex min-w-0 items-start gap-3">
                <div
                  className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl ${
                    canAdmit
                      ? "bg-emerald-100 text-emerald-600"
                      : alreadyUsed
                        ? "bg-amber-100 text-amber-600"
                        : "bg-rose-100 text-rose-600"
                  }`}
                >
                  {canAdmit ? (
                    <CheckCircle2 className="h-7 w-7" />
                  ) : alreadyUsed ? (
                    <ShieldAlert className="h-7 w-7" />
                  ) : (
                    <XCircle className="h-7 w-7" />
                  )}
                </div>
                <div className="min-w-0">
                  <p
                    className={`text-lg font-bold leading-tight ${
                      canAdmit ? "text-emerald-700" : alreadyUsed ? "text-amber-700" : "text-rose-700"
                    }`}
                  >
                    {canAdmit ? "Valid — admit guest" : alreadyUsed ? "Already used" : "Invalid ticket"}
                  </p>
                  <p className="mt-0.5 truncate text-sm text-gray-600">{eventTitle}</p>
                  {result.message && (
                    <p className="mt-1 text-xs text-gray-500">{result.message}</p>
                  )}
                </div>
              </div>
              <button
                type="button"
                onClick={scanNext}
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gray-100 text-gray-600"
                aria-label="Close"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {result.ticket && (
              <div className="mb-4 grid grid-cols-2 gap-2 rounded-xl bg-gray-50 p-3 text-sm">
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-gray-400">ID</p>
                  <p className="font-mono text-gray-900">{result.ticket.id.slice(0, 8)}…</p>
                </div>
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-gray-400">Guest</p>
                  <p className="truncate text-gray-900">{result.ticket.buyer_name || "—"}</p>
                </div>
                {result.ticket.event?.location && (
                  <div className="col-span-2">
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-gray-400">Venue</p>
                    <p className="text-gray-900">{result.ticket.event.location}</p>
                  </div>
                )}
              </div>
            )}

            {error && (
              <p className="mb-3 rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700">{error}</p>
            )}

            <div className="flex flex-col gap-2">
              {canAdmit && (
                <button
                  type="button"
                  onClick={markAsUsed}
                  disabled={marking}
                  className="inline-flex h-14 w-full items-center justify-center gap-2 rounded-2xl bg-emerald-600 text-lg font-bold text-white shadow-lg shadow-emerald-600/30 disabled:opacity-60 active:scale-[0.99]"
                >
                  {marking ? (
                    <>
                      <Loader2 className="h-5 w-5 animate-spin" /> Admitting…
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="h-6 w-6" /> Admit guest
                    </>
                  )}
                </button>
              )}
              <button
                type="button"
                onClick={scanNext}
                className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-2xl border border-gray-200 bg-white text-base font-semibold text-gray-800 active:scale-[0.99]"
              >
                <Camera className="h-5 w-5" />
                Scan next
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
