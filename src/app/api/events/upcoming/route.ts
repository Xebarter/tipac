import { NextRequest, NextResponse } from "next/server";
import { supabase } from "@/lib/supabaseClient";

function todayLocalISODate() {
  const now = new Date();
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, "0");
  const dd = String(now.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

export async function GET(req: NextRequest) {
  try {
    const limitParam = req.nextUrl.searchParams.get("limit");
    const limit = limitParam ? Math.min(Math.max(parseInt(limitParam, 10) || 0, 1), 50) : null;
    const today = todayLocalISODate();

    let query = supabase
      .from("events")
      .select(
        "id, title, date, time, location, description, image_url, is_published, organizer_name, organizer_logo_url, sponsor_logos"
      )
      .eq("is_published", true)
      .gte("date", today)
      .order("date", { ascending: true });

    if (limit) {
      query = query.limit(limit);
    }

    const { data, error } = await query;

    if (error) {
      const message = [error.message, error.code, error.details, error.hint]
        .filter(Boolean)
        .join(" | ");
      console.error("Upcoming events query failed:", message || error);
      return NextResponse.json(
        { error: message || "Failed to fetch upcoming events" },
        { status: 500 }
      );
    }

    return NextResponse.json({ events: data ?? [] });
  } catch (err) {
    console.error("Upcoming events route error:", err);
    return NextResponse.json(
      { error: "Failed to fetch upcoming events" },
      { status: 500 }
    );
  }
}
