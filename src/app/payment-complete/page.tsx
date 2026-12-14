// src/app/payment-complete/page.tsx
import { Suspense } from "react";
import PaymentCompleteContent from "./PaymentCompleteContent";

// The main page component, which can be prerendered (server component)
export default function PaymentComplete() {
  return (
    <section className="py-6 sm:py-16 bg-gradient-to-b from-gray-900 to-black relative overflow-hidden min-h-[100dvh] flex items-center justify-center">
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_30%,rgba(139,92,246,0.12)_0%,transparent_65%)] pointer-events-none" />
      <div className="container mx-auto px-4 relative z-10">
        <Suspense
          fallback={
            <div className="max-w-md mx-auto rounded-3xl border border-white/10 bg-white/[0.04] backdrop-blur-md px-5 py-12 text-center">
              <div className="mx-auto mb-6 h-16 w-16 rounded-full border-4 border-white/10 border-t-blue-500 animate-spin" />
              <h2 className="text-xl font-semibold text-white mb-1">Loading...</h2>
              <p className="text-sm text-gray-400">
                Please wait while we process your payment.
              </p>
            </div>
          }
        >
          <PaymentCompleteContent />
        </Suspense>
      </div>
    </section>
  );
}