import { Suspense } from "react";
import { createClient } from "@supabase/supabase-js";
import TicketsClient from "./TicketsClient";

// Serve a pre-rendered page with events already in the HTML; refresh in the background.
export const revalidate = 30;

async function getInitialData() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL || "";
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "";
  if (!url || !key) return { events: null, ticketTypes: null };

  try {
    const supabase = createClient(url, key, { auth: { persistSession: false } });
    const [eventsRes, typesRes] = await Promise.all([
      supabase
        .from("events")
        .select("*")
        .eq("is_published", true)
        .order("date", { ascending: true }),
      supabase.from("ticket_types").select("*").eq("is_active", true),
    ]);
    if (eventsRes.error || typesRes.error) {
      console.error("Tickets prefetch failed", eventsRes.error || typesRes.error);
      return { events: null, ticketTypes: null };
    }
    return { events: eventsRes.data ?? [], ticketTypes: typesRes.data ?? [] };
  } catch (err) {
    console.error("Tickets prefetch failed", err);
    return { events: null, ticketTypes: null };
  }
}

export default async function TicketsPage() {
  const { events, ticketTypes } = await getInitialData();
  return (
    <Suspense fallback={null}>
      <TicketsClient initialEvents={events} initialTicketTypes={ticketTypes} />
    </Suspense>
  );
}
