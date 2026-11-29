import { supabase } from "./supabase";

// One line in the Activity history.
// The text is built on the screen (so it follows the app language). Only plain facts are stored here,
// which also keeps the offline copy valid when the user switches language.
export type ActivityKind =
  | "request" // you asked for a document
  | "report" // you reported an incident
  | "report_resolved" // an official resolved your report
  | "sos" // you sent an SOS alert
  | "feedback" // you sent feedback
  | "notification"; // something happened to your account (status updates, announcements, approvals ...)

export type ActivityItem = {
  id: string;
  at: string; // ISO timestamp
  kind: ActivityKind;
  /** doc type, incident type, emergency type, feedback category, or notification type */
  subject?: string | null;
  ref?: string | null;
  /** notifications only: text written by the server, shown as is */
  title?: string | null;
  body?: string | null;
  route?: string | null;
};

type Role = "resident" | "official";

// Plenty for a barangay app, and below Supabase's 1000-row default cap.
const LIMIT = 500;

// Postgres/PostgREST errors carry a `code`. Network failures don't (same rule as lib/offline.ts).
const isNetworkError = (e: any) => !e?.code;

/**
 * Runs one source. A real database error (a column or table that isn't there, a blocked policy)
 * only drops that source and is logged, so one problem can't blank the whole history.
 * A network failure is thrown, so the screen can show "offline" and keep the saved copy.
 */
async function source(name: string, run: () => PromiseLike<{ data: any[] | null; error: any }>) {
  try {
    const { data, error } = await run();
    if (error) throw error;
    return data ?? [];
  } catch (e: any) {
    if (isNetworkError(e)) throw e;
    console.log(`activity: skipped "${name}":`, e?.message ?? e);
    return [];
  }
}

/**
 * Everything that has happened on this account, newest first is applied later by the screen.
 *
 * Profile changes (editing details, photo, password) are deliberately not recorded here.
 *
 * Residents: their own document requests, incident reports (and when one is resolved), SOS alerts,
 * feedback, and the notifications they received.
 * Officials: the notifications they received and the feedback they sent. Residents' requests, reports
 * and SOS alerts are not listed, because an official's account can read all of them.
 */
export async function fetchActivity(userId: string, role: Role): Promise<ActivityItem[]> {
  const resident = role === "resident";

  const [requests, reports, sos, feedback, notes] = await Promise.all([
    resident
      ? source("document_requests", () =>
          supabase
            .from("document_requests")
            .select("id, ref, doc_type, created_at")
            .eq("user_id", userId)
            .order("created_at", { ascending: false })
            .limit(LIMIT)
        )
      : [],
    resident
      ? source("incident_reports", () =>
          supabase
            .from("incident_reports")
            .select("id, ref, type, created_at, resolved_at")
            .eq("user_id", userId)
            .order("created_at", { ascending: false })
            .limit(LIMIT)
        )
      : [],
    resident
      ? source("sos_alerts", () =>
          supabase
            .from("sos_alerts")
            .select("id, ref, type, created_at")
            .eq("user_id", userId)
            .order("created_at", { ascending: false })
            .limit(LIMIT)
        )
      : [],
    source("feedback", () =>
      supabase
        .from("feedback")
        .select("id, category, created_at")
        .eq("user_id", userId)
        .order("created_at", { ascending: false })
        .limit(LIMIT)
    ),
    source("notifications", () =>
      supabase
        .from("notifications")
        .select("id, type, title, body, route, created_at")
        .eq("user_id", userId)
        .order("created_at", { ascending: false })
        .limit(LIMIT)
    ),
  ]);

  const items: ActivityItem[] = [];

  for (const r of requests)
    items.push({ id: `request:${r.id}`, at: r.created_at, kind: "request", subject: r.doc_type, ref: r.ref, route: "/requests" });

  for (const r of reports) {
    items.push({ id: `report:${r.id}`, at: r.created_at, kind: "report", subject: r.type, ref: r.ref, route: "/reports" });
    if (r.resolved_at)
      items.push({
        id: `report_resolved:${r.id}`,
        at: r.resolved_at,
        kind: "report_resolved",
        subject: r.type,
        ref: r.ref,
        route: "/reports",
      });
  }

  for (const s of sos) items.push({ id: `sos:${s.id}`, at: s.created_at, kind: "sos", subject: s.type, ref: s.ref });

  for (const f of feedback) items.push({ id: `feedback:${f.id}`, at: f.created_at, kind: "feedback", subject: f.category });

  for (const n of notes)
    items.push({
      id: `notification:${n.id}`,
      at: n.created_at,
      kind: "notification",
      subject: n.type,
      title: n.title,
      body: n.body,
      route: n.route,
    });

  return items;
}
