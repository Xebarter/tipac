"use client";

import { useState, useEffect, useRef } from "react";
import { Button } from "@/components/ui/button";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { generateTicketPDF, warmUpTicketGenerator } from "@/lib/ticketGenerator";
import PaymentProgress, { type PaymentStage } from "@/components/PaymentProgress";

export default function PaymentCompleteContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [paymentStatus, setPaymentStatus] = useState<string | null>(null);
  const [orderId, setOrderId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [ticketData, setTicketData] = useState<any>(null);
  const [downloading, setDownloading] = useState(false);
  const [stage, setStage] = useState<PaymentStage>("verifying");

  const sleep = (ms: number) => new Promise((res) => setTimeout(res, ms));

  // Load the PDF libraries while we wait for the payment, so the ticket is ready instantly.
  useEffect(() => {
    warmUpTicketGenerator();
  }, []);

  // Let the progress ring finish at 100% before revealing the result.
  const finishProgress = async () => {
    setStage("done");
    await sleep(550);
  };

  const isIOSDevice = () => {
    if (typeof navigator === "undefined") return false;
    const ua = navigator.userAgent || "";
    const platform = (navigator as any).platform || "";
    const maxTouchPoints = (navigator as any).maxTouchPoints || 0;
    const iOSByUA = /iPad|iPhone|iPod/i.test(ua);
    const iPadOSDesktopMode = platform === "MacIntel" && maxTouchPoints > 1;
    return iOSByUA || iPadOSDesktopMode;
  };

  // Cache the generated PDF so that tapping "Download Ticket" can trigger the
  // download synchronously inside the user gesture. Mobile browsers (especially
  // iOS Safari and Android Chrome) block or cancel downloads/new tabs that are
  // started after a long async operation such as PDF generation.
  const pdfCacheRef = useRef<{ ticketId: string; blob: Blob } | null>(null);

  const getTicketBlob = async (ticket: any): Promise<Blob> => {
    if (pdfCacheRef.current && pdfCacheRef.current.ticketId === ticket.id) {
      return pdfCacheRef.current.blob;
    }
    const blob = await generateTicketPDF(ticket);
    pdfCacheRef.current = { ticketId: ticket.id, blob };
    return blob;
  };

  const saveBlob = (blob: Blob, filename: string) => {
    // Make sure the blob has the right MIME type (some mobile browsers need it)
    const pdfBlob =
      blob.type === "application/pdf"
        ? blob
        : new Blob([blob], { type: "application/pdf" });
    const url = URL.createObjectURL(pdfBlob);
    const a = document.createElement("a");
    a.href = url;
    if (isIOSDevice()) {
      // iOS Safari ignores the `download` attribute for blobs; open the PDF in a
      // new tab instead, from where the user can share/save it.
      a.target = "_blank";
      a.rel = "noopener";
    } else {
      a.download = filename;
    }
    a.style.display = "none";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    // Never revoke immediately: Android Chrome / Safari hand the blob URL to the
    // download manager asynchronously and revoking early cancels the download.
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  };

  const downloadTicket = async (ticket: any, opts: { auto?: boolean } = {}) => {
    try {
      // iOS blocks programmatic new tabs/downloads that aren't triggered by a tap,
      // so the automatic attempt is skipped there. The user taps the button instead.
      if (opts.auto && isIOSDevice()) return false;

      setDownloading(true);
      const blob = await getTicketBlob(ticket);
      saveBlob(blob, `tipac-ticket-${ticket.id.substring(0, 8)}.pdf`);
      setDownloading(false);
      return true;
    } catch (error) {
      console.error("Error generating ticket PDF:", error);
      setDownloading(false);
      return false;
    }
  };

  // Pre-generate the PDF so the button works instantly on tap.
  const prepareTicket = async (ticket: any) => {
    try {
      await getTicketBlob(ticket);
    } catch (error) {
      console.error("Error pre-generating ticket PDF:", error);
    }
  };

  useEffect(() => {
    const fetchPaymentStatus = async () => {
      const ticketIdParam = searchParams.get("ticketId");
      const method = searchParams.get("method");
      const failedFlag = searchParams.get("failed");

      // Mobile Money return URL: /payment-complete?ticketId=...&method=mm
      if (ticketIdParam && method === "mm") {
        setOrderId(ticketIdParam);

        if (failedFlag === "1") {
          setPaymentStatus("Payment was not completed");
          setLoading(false);
          return;
        }

        try {
          const maxAttempts = 60;
          const delayMs = 1200;
          let confirmed = false;

          for (let attempt = 0; attempt < maxAttempts; attempt++) {
            const response = await fetch(
              `/api/tickets/mobile-money/status?ticketId=${encodeURIComponent(ticketIdParam)}`
            );
            const statusData = await response.json().catch(() => null);

            if (response.ok && statusData) {
              const desc = (
                statusData.payment_status_description ||
                statusData.status ||
                ""
              )
                .toString()
                .toLowerCase();
              setPaymentStatus(statusData.payment_status_description || statusData.status || "");

              if (statusData.status === "confirmed" || desc.includes("successful")) {
                confirmed = true;
                break;
              }
              if (statusData.status === "failed") {
                setPaymentStatus("Payment was not completed");
                setLoading(false);
                return;
              }
            }
            if (attempt < maxAttempts - 1) await sleep(delayMs);
          }

          if (confirmed) {
            setPaymentStatus("successful");
            setStage("preparing");
            const ticketResponse = await fetch(`/api/tickets/fetch/${ticketIdParam}`);
            const ticketPayload = await ticketResponse.json().catch(() => null);
            if (ticketResponse.ok && ticketPayload) {
              const ticket = ticketPayload.ticket || ticketPayload;
              await prepareTicket(ticket);
              setTicketData(ticket);
              const downloadSuccess = await downloadTicket(ticket, { auto: true });
              if (!downloadSuccess) {
                console.warn("Automatic ticket download skipped or failed");
              }
              await finishProgress();
            } else {
              setPaymentStatus("Ticket retrieval failed");
            }
          } else {
            setPaymentStatus("Unable to verify payment status");
          }
        } catch (error) {
          console.error("Error verifying mobile money payment:", error);
          setPaymentStatus("Error verifying payment status");
        } finally {
          setLoading(false);
        }
        return;
      }

      // Card checkout return — support multiple casing variants
      const possibleKeys = [
        "OrderTrackingId",
        "orderTrackingId",
        "OrderTrackingID",
        "ordertrackingid",
        "ordertrackingId",
      ];

      let orderTrackingId: string | null = null;
      for (const key of possibleKeys) {
        const val = searchParams.get(key);
        if (val) {
          orderTrackingId = val;
          break;
        }
      }

      setOrderId(orderTrackingId);

      if (!orderTrackingId) {
        setPaymentStatus("No order ID provided");
        setLoading(false);
        return;
      }

      try {
        const maxAttempts = 40;
        const delayMs = 1200;
        let statusData: any = null;

        for (let attempt = 0; attempt < maxAttempts; attempt++) {
          const response = await fetch(
            `/api/tickets/card/status?orderTrackingId=${orderTrackingId}`
          );
          statusData = await response.json().catch(() => null);

          if (
            response.ok &&
            statusData &&
            (statusData.payment_status_description || statusData.status)
          ) {
            const desc = (
              statusData.payment_status_description ||
              statusData.status ||
              ""
            )
              .toString()
              .toLowerCase();
            setPaymentStatus(
              statusData.payment_status_description || statusData.status || ""
            );

            if (desc.includes("completed") || desc.includes("successful")) {
              break;
            }
            if (desc.includes("failed") || desc.includes("invalid")) {
              break;
            }
          }

          if (attempt < maxAttempts - 1) await sleep(delayMs);
        }

        if (!statusData) {
          setPaymentStatus("Unable to verify payment status");
          setLoading(false);
          return;
        }

        const finalDesc = (
          statusData.payment_status_description ||
          statusData.status ||
          ""
        )
          .toString()
          .toLowerCase();

        if (finalDesc.includes("completed") || finalDesc.includes("successful")) {
          setStage("preparing");
          let ticketResponse = await fetch(`/api/tickets/fetch/${orderTrackingId}`);

          if (!ticketResponse.ok) {
            ticketResponse = await fetch(`/api/tickets/verify/${orderTrackingId}`);
          }

          const ticketPayload = await ticketResponse.json().catch(() => null);

          if (ticketResponse.ok && ticketPayload) {
            const ticket = ticketPayload.ticket || ticketPayload;
            await prepareTicket(ticket);
            setTicketData(ticket);

            const downloadSuccess = await downloadTicket(ticket, { auto: true });
            if (!downloadSuccess) {
              console.warn("Automatic ticket download failed - user can use manual download button");
            }
            await finishProgress();
          } else {
            setPaymentStatus("Ticket retrieval failed");
          }
        } else {
          setPaymentStatus(
            statusData.payment_status_description ||
              statusData.status ||
              "Payment not completed"
          );
        }
      } catch (error) {
        console.error("Error verifying payment status:", error);
        setPaymentStatus("Error verifying payment status");
      } finally {
        setLoading(false);
      }
    };

    fetchPaymentStatus();
  }, [searchParams]);

  const isSuccess =
    !!paymentStatus &&
    (paymentStatus.toLowerCase().includes("completed") ||
      paymentStatus.toLowerCase().includes("successful"));

  const actionBase =
    "w-full h-14 sm:h-12 rounded-xl text-base font-semibold touch-manipulation select-none transition-all duration-200 active:scale-[0.98]";

  return (
    <div className="w-full max-w-md sm:max-w-lg mx-auto">
      <div className="rounded-3xl border border-white/10 bg-white/[0.04] backdrop-blur-md shadow-2xl shadow-black/50 px-5 py-8 sm:px-10 sm:py-12 text-center">
        {loading ? (
          <div className="py-4 animate-in fade-in duration-300">
            <PaymentProgress
              stage={stage}
              steps={["Payment approved", "Confirm payment", "Prepare ticket"]}
              subtitle={
                stage === "verifying"
                  ? "Please keep this page open. This only takes a few seconds."
                  : undefined
              }
            />
          </div>
        ) : (
          <div className="animate-in fade-in slide-in-from-bottom-2 duration-500">
            {isSuccess ? (
              <>
                <div className="mx-auto mb-6 flex h-20 w-20 sm:h-24 sm:w-24 items-center justify-center rounded-full bg-green-500/15 ring-8 ring-green-500/10 border border-green-500/40">
                  <svg
                    className="h-10 w-10 sm:h-12 sm:w-12 text-green-400"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                    xmlns="http://www.w3.org/2000/svg"
                  >
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M5 13l4 4L19 7" />
                  </svg>
                </div>
                <h1 className="text-2xl sm:text-4xl font-bold text-white mb-3 leading-tight">
                  Payment Successful!
                </h1>
                <p className="text-base sm:text-lg text-gray-300 mb-4 leading-relaxed">
                  Thank you for your purchase. Your ticket has been confirmed.
                </p>
                {orderId && (
                  <div className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-4 py-1.5 text-sm text-gray-300 mb-6">
                    <span className="text-gray-500">Order</span>
                    <span className="font-mono tracking-wide">{orderId.substring(0, 8)}</span>
                  </div>
                )}

                {ticketData && (
                  <div className="mt-2 mb-2">
                    <Button
                      onClick={() => downloadTicket(ticketData)}
                      disabled={downloading}
                      className={`${actionBase} bg-gradient-to-r from-purple-600 to-blue-600 text-white shadow-lg shadow-purple-900/40 hover:opacity-90 disabled:opacity-70`}
                    >
                      {downloading ? (
                        <>
                          <svg className="animate-spin mr-3 h-6 w-6 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                          </svg>
                          Preparing Download...
                        </>
                      ) : (
                        <>
                          <svg className="mr-3 h-6 w-6" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
                          </svg>
                          Download Ticket
                        </>
                      )}
                    </Button>
                    <p className="mt-3 text-sm text-gray-400 leading-relaxed">
                      {isIOSDevice()
                        ? "Tap the button to open your ticket, then use Share to save it."
                        : "Your ticket downloads automatically. Didn't get it? Tap the button above."}
                    </p>
                  </div>
                )}
              </>
            ) : (
              <>
                <div className="mx-auto mb-6 flex h-20 w-20 sm:h-24 sm:w-24 items-center justify-center rounded-full bg-red-500/15 ring-8 ring-red-500/10 border border-red-500/40">
                  <svg
                    className="h-10 w-10 sm:h-12 sm:w-12 text-red-400"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                    xmlns="http://www.w3.org/2000/svg"
                  >
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M6 18L18 6M6 6l12 12" />
                  </svg>
                </div>
                <h1 className="text-2xl sm:text-4xl font-bold text-white mb-3 leading-tight">
                  Payment Issue
                </h1>
                <p className="text-base sm:text-lg text-gray-300 mb-4 leading-relaxed">
                  There was an issue with your payment.
                </p>
                {paymentStatus && (
                  <div className="mb-2 rounded-xl border border-red-500/20 bg-red-500/10 px-4 py-3 text-sm text-red-200 break-words">
                    {paymentStatus}
                  </div>
                )}
              </>
            )}

            <div className="mt-8 flex flex-col gap-3 pb-[env(safe-area-inset-bottom)]">
              <Button
                asChild
                className={`${actionBase} ${
                  isSuccess
                    ? "bg-white/10 text-white border border-white/15 hover:bg-white/15"
                    : "bg-gradient-to-r from-purple-600 to-blue-600 text-white shadow-lg shadow-purple-900/40 hover:opacity-90"
                }`}
              >
                <Link href="/tickets">Buy More Tickets</Link>
              </Button>
              <Button
                asChild
                variant="outline"
                className={`${actionBase} border-white/20 bg-transparent text-white hover:bg-white/10 hover:text-white`}
              >
                <Link href="/">Return Home</Link>
              </Button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
