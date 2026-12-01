import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { useFocusEffect, useRouter } from "expo-router";
import type { TFunction } from "i18next";
import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Pressable, RefreshControl, ScrollView, Text, View } from "react-native";
import { CREAM, DARK, GOLD, IconName, INK, MUTED, RED } from "../../components/ui";
import { useAuth } from "../../context/AuthContext";
import { useUnreadCount } from "../../lib/notifications";
import { useCached } from "../../lib/offline";
import { supabase } from "../../lib/supabase";

type Sos = { id: string; type: string; address: string | null; resident_name: string | null; created_at: string };
type Activity = {
  id: string;
  icon: IconName;
  kind: "report" | "resolved" | "request" | "signup";
  type?: string; // incident type or document type, as stored (English)
  address?: string;
  name?: string;
  at: string;
  color: string;
};
type Dashboard = {
  submitted: number; // new document requests nobody has started
  processing: number; // document requests being worked on
  newReports: number; // incident reports still "Received"
  toApprove: number; // residents waiting for approval
  sos: Sos[]; // active SOS alerts
  activity: Activity[];
};

const EMPTY: Dashboard = {
  submitted: 0,
  processing: 0,
  newReports: 0,
  toApprove: 0,
  sos: [],
  activity: [],
};

const ACTIONS: { key: string; icon: IconName; route: string; label?: string; sub?: string }[] = [
  { key: "requests", icon: "document-text-outline", route: "/official-requests" },
  { key: "reports", icon: "alert-circle-outline", route: "/official-reports" },
  { key: "approvals", icon: "people-outline", route: "/approvals" },
  { key: "announcements", icon: "megaphone-outline", route: "/announcements-manage" },
  { key: "directory", icon: "book-outline", route: "/residents" },
  {
    key: "feedback",
    icon: "star-outline",
    route: "/official-feedback",
    label: "Service ratings",
    sub: "See how residents rate our service",
  },
];

function greeting(t: TFunction) {
  const h = new Date().getHours();
  if (h < 12) return t("official.morning");
  if (h < 18) return t("official.afternoon");
  return t("official.evening");
}

function timeAgo(iso: string, now: number, t: TFunction) {
  const s = Math.max(0, Math.floor((now - new Date(iso).getTime()) / 1000));
  if (s < 60) return t("time.justNow");
  const m = Math.floor(s / 60);
  if (m < 60) return t("time.min", { n: m });
  const h = Math.floor(m / 60);
  if (h < 24) return t(h === 1 ? "time.hr" : "time.hrs", { n: h });
  const d = Math.floor(h / 24);
  return t(d === 1 ? "time.day" : "time.days", { n: d });
}

// "Ana Cruz" -> "A. Cruz" (empty when there is no name)
function shortName(full?: string | null) {
  const parts = (full ?? "").trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "";
  if (parts.length === 1) return parts[0];
  return `${parts[0][0].toUpperCase()}. ${parts[parts.length - 1]}`;
}

// builds the sentence when the screen draws, so it follows the chosen language
function activityText(a: Activity, t: TFunction) {
  const label = a.type
    ? t(`${a.kind === "request" ? "docTypes" : "incidentTypes"}.${a.type}`, { defaultValue: a.type })
    : "";
  return t(`official.activity.${a.kind}`, {
    type: label,
    doc: label,
    address: a.address ?? "",
    name: a.name || t("official.aResident"),
  });
}

function SectionTitle({ children }: { children: string }) {
  return <Text style={{ color: INK, fontSize: 16, fontFamily: "REM_BOLD", marginBottom: 10, marginLeft: 4 }}>{children}</Text>;
}

const countOf = (table: string) => supabase.from(table).select("id", { count: "exact", head: true });

export default function OfficialHome() {
  const router = useRouter();
  const { t } = useTranslation();
  const { userId } = useAuth();
  const unread = useUnreadCount(userId);
  const go = (path: string) => router.navigate(path as any);

  const [refreshing, setRefreshing] = useState(false);
  const [now, setNow] = useState(Date.now());

  // keeps "5 min ago" labels fresh
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 60000);
    return () => clearInterval(id);
  }, []);

  const profile = useCached<{ full_name: string | null; position: string | null }>(
    userId ? `official-profile:${userId}` : null,
    async () => {
      const { data, error } = await supabase
        .from("profiles")
        .select("full_name, position")
        .eq("id", userId!)
        .single();
      if (error) throw error;
      return data;
    }
  );

  // the key changed to v3 so old saved data (which used "location") is not reused
  const dash = useCached<Dashboard>("official-home-v3", async () => {
    const [
      submitted,
      processing,
      newReports,
      toApprove,
      sos,
      reportsRecent,
      reportsResolved,
      requestsRecent,
      signupsRecent,
    ] = await Promise.all([
      countOf("document_requests").eq("status", "Submitted"),
      countOf("document_requests").eq("status", "Processing"),
      countOf("incident_reports").eq("status", "Received"),
      countOf("profiles").eq("status", "pending").eq("requested_role", "resident"),
      supabase
        .from("sos_alerts")
        .select("id, type, address, resident_name, created_at")
        .eq("status", "Active")
        .order("created_at", { ascending: false })
        .limit(20),
      supabase
        .from("incident_reports")
        .select("id, type, address, created_at")
        .order("created_at", { ascending: false })
        .limit(5),
      supabase
        .from("incident_reports")
        .select("id, type, resolved_at")
        .not("resolved_at", "is", null)
        .order("resolved_at", { ascending: false })
        .limit(5),
      supabase
        .from("document_requests")
        .select("id, doc_type, full_name, created_at")
        .order("created_at", { ascending: false })
        .limit(5),
      supabase
        .from("profiles")
        .select("id, full_name, created_at")
        .eq("status", "pending")
        .eq("requested_role", "resident")
        .order("created_at", { ascending: false })
        .limit(5),
    ]);

    const all = [
      submitted, processing, newReports, toApprove,
      sos, reportsRecent, reportsResolved, requestsRecent, signupsRecent,
    ];
    const failed = all.find((r) => r.error);
    if (failed?.error) throw failed.error;

    const activity: Activity[] = [];
    for (const r of reportsRecent.data ?? []) {
      activity.push({
        id: `report-${r.id}`,
        icon: "alert-circle-outline",
        kind: "report",
        type: r.type,
        address: r.address,
        at: r.created_at,
        color: "#FFD9A8",
      });
    }
    for (const r of reportsResolved.data ?? []) {
      activity.push({
        id: `resolved-${r.id}`,
        icon: "checkmark-done-outline",
        kind: "resolved",
        type: r.type,
        at: r.resolved_at,
        color: "#CDEFD3",
      });
    }
    for (const r of requestsRecent.data ?? []) {
      activity.push({
        id: `request-${r.id}`,
        icon: "document-text-outline",
        kind: "request",
        type: r.doc_type,
        name: shortName(r.full_name),
        at: r.created_at,
        color: "#FFD966",
      });
    }
    for (const r of signupsRecent.data ?? []) {
      activity.push({
        id: `signup-${r.id}`,
        icon: "person-add-outline",
        kind: "signup",
        name: shortName(r.full_name),
        at: r.created_at,
        color: "#FFF1C2",
      });
    }
    activity.sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime());

    return {
      submitted: submitted.count ?? 0,
      processing: processing.count ?? 0,
      newReports: newReports.count ?? 0,
      toApprove: toApprove.count ?? 0,
      sos: (sos.data ?? []) as Sos[],
      activity: activity.slice(0, 6),
    };
  });

  // live updates: anything that changes one of these tables refreshes the dashboard
  useEffect(() => {
    const channel = supabase
      .channel("official-home")
      .on("postgres_changes", { event: "*", schema: "public", table: "sos_alerts" }, () => dash.refresh())
      .on("postgres_changes", { event: "*", schema: "public", table: "incident_reports" }, () => dash.refresh())
      .on("postgres_changes", { event: "*", schema: "public", table: "document_requests" }, () => dash.refresh())
      .on("postgres_changes", { event: "*", schema: "public", table: "profiles" }, () => {
        dash.refresh();
        profile.refresh();
      })
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [dash.refresh, profile.refresh]);

  useFocusEffect(
    useCallback(() => {
      dash.refresh();
      profile.refresh();
    }, [dash.refresh, profile.refresh])
  );

  const onRefresh = async () => {
    setRefreshing(true);
    await Promise.all([dash.refresh(), profile.refresh()]);
    setRefreshing(false);
  };

  const d = dash.data ?? EMPTY;
  const me = profile.data;
  const displayName = [me?.position, me?.full_name].filter(Boolean).join(" ") || t("official.barangayOfficial");

  // A tile with no `value` is a shortcut, shown as a label and a short line instead of a number.
  const stats: { label: string; value?: number; sub?: string; icon: IconName; route: string; tint: string }[] = [
    { label: t("official.stats.pending"), value: d.submitted + d.processing, icon: "document-text-outline", route: "/official-requests", tint: "#FFD966" },
    { label: t("official.stats.newReports"), value: d.newReports, icon: "megaphone-outline", route: "/official-reports", tint: "#FFD9A8" },
    { label: t("official.stats.toApprove"), value: d.toApprove, icon: "person-add-outline", route: "/approvals", tint: "#FFF1C2" },
    { label: t("official.stats.activity"), sub: t("official.stats.activitySub"), icon: "time-outline", route: "/activity", tint: "#CDEFD3" },
  ];

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: CREAM }}
      contentContainerStyle={{ paddingBottom: 130 }}
      showsVerticalScrollIndicator={false}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
    >
      {/* Dark header: this is what sets the officials' side apart */}
      <View
        style={{
          borderBottomLeftRadius: 24,
          borderBottomRightRadius: 24,
          backgroundColor: "#3A2304",
          shadowColor: "#000",
          shadowOffset: { width: 0, height: 4 },
          shadowOpacity: 0.25,
          shadowRadius: 6,
          elevation: 8,
          zIndex: 1,
        }}
      >
        <LinearGradient
          colors={DARK}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 0 }}
          style={{ position: "absolute", top: -600, left: 0, right: 0, height: 600 }}
        />
        <LinearGradient
          colors={DARK}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={{
            paddingTop: 48,
            paddingHorizontal: 20,
            paddingBottom: 22,
            borderBottomLeftRadius: 24,
            borderBottomRightRadius: 24,
            overflow: "hidden",
          }}
        >
          <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
            <View style={{ flex: 1 }}>
              <Text style={{ color: "#C9A870", fontSize: 13, fontFamily: "REM_REGULAR" }}>{greeting(t)}</Text>
              <Text numberOfLines={1} style={{ color: GOLD, fontSize: 22, fontFamily: "REM_BOLD", marginTop: 2 }}>
                {displayName}
              </Text>
              <View
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 4,
                  alignSelf: "flex-start",
                  backgroundColor: GOLD,
                  borderRadius: 12,
                  paddingHorizontal: 10,
                  paddingVertical: 3,
                  marginTop: 8,
                }}
              >
                <Ionicons name="shield-checkmark" size={12} color={INK} />
                <Text style={{ color: INK, fontSize: 11, fontFamily: "REM_BOLD" }}>{t("official.barangayOfficial")}</Text>
              </View>
            </View>

            <Pressable
              onPress={() => go("/settings")}
              hitSlop={10}
              style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: "rgba(255,217,102,0.15)", alignItems: "center", justifyContent: "center" }}
            >
              <Ionicons name="settings-outline" size={22} color={GOLD} />
            </Pressable>

            <Pressable onPress={() => router.navigate("/notifications")} hitSlop={10}>
              <Ionicons name="notifications" size={24} color="#C9A870" />
              {unread > 0 && (
                <View
                  style={{
                    position: "absolute",
                    top: -4,
                    right: -6,
                    minWidth: 16,
                    height: 16,
                    borderRadius: 8,
                    paddingHorizontal: 3,
                    backgroundColor: "#D92D20",
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <Text style={{ color: "#fff", fontSize: 10, fontFamily: "REM_BOLD" }}>
                    {unread > 9 ? "9+" : unread}
                  </Text>
                </View>
              )}
            </Pressable>
          </View>
        </LinearGradient>
      </View>

      <View style={{ paddingHorizontal: 20, paddingTop: 20, gap: 22 }}>
        {dash.offline && (
          <Text
            style={{
              color: "#7A3E00",
              backgroundColor: "#FFD9A8",
              borderRadius: 16,
              padding: 8,
              textAlign: "center",
              fontSize: 11,
              fontFamily: "REM_BOLD",
            }}
          >
            {t("common.offline")}
          </Text>
        )}

        {d.sos.length > 0 && (
          <View style={{ backgroundColor: "#FFE3DF", borderRadius: 24, padding: 14, gap: 10, borderWidth: 2, borderColor: RED }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
              <View style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: RED, alignItems: "center", justifyContent: "center" }}>
                <Ionicons name="warning" size={20} color="#fff" />
              </View>
              <Text style={{ flex: 1, color: "#7A1F00", fontSize: 15, fontFamily: "REM_BOLD" }}>
                {t(d.sos.length === 1 ? "official.sosOne" : "official.sosMany", { n: d.sos.length })}
              </Text>
              <Pressable onPress={() => go("/sos-alerts")} hitSlop={8}>
                <Text style={{ color: "#7A1F00", fontSize: 12, fontFamily: "REM_BOLD" }}>{t("official.viewAll")}</Text>
              </Pressable>
            </View>

            {d.sos.slice(0, 3).map((a) => (
              <Pressable
                key={a.id}
                onPress={() => go("/sos-alerts")}
                style={{ backgroundColor: "#fff", borderRadius: 20, paddingVertical: 10, paddingHorizontal: 14, flexDirection: "row", alignItems: "center", gap: 10 }}
              >
                <View style={{ flex: 1 }}>
                  <Text style={{ color: INK, fontSize: 14, fontFamily: "REM_BOLD" }}>
                    {t(`emergencyTypes.${a.type}`, { defaultValue: a.type })} · {a.resident_name ?? t("official.unknownResident")}
                  </Text>
                  <Text numberOfLines={1} style={{ color: MUTED, fontSize: 11, marginTop: 2, fontFamily: "REM_REGULAR" }}>
                    {a.address || t("official.locationNotShared")} · {timeAgo(a.created_at, now, t)}
                  </Text>
                </View>
                <View style={{ backgroundColor: RED, borderRadius: 14, paddingHorizontal: 12, paddingVertical: 6 }}>
                  <Text style={{ color: "#fff", fontSize: 12, fontFamily: "REM_BOLD" }}>{t("official.respond")}</Text>
                </View>
              </Pressable>
            ))}
          </View>
        )}

        <View>
          <SectionTitle>{t("official.overview")}</SectionTitle>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 12 }}>
            {stats.map((s) => (
              <Pressable
                key={s.route + s.label}
                onPress={() => go(s.route)}
                style={{ width: "47.8%", backgroundColor: "#fff", borderRadius: 24, padding: 14, gap: 10 }}
              >
                <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: s.tint, alignItems: "center", justifyContent: "center" }}>
                  <Ionicons name={s.icon} size={22} color={INK} />
                </View>
                {s.value === undefined ? (
                  <View>
                    <Text style={{ color: INK, fontSize: 15, fontFamily: "REM_BOLD" }}>{s.label}</Text>
                    {s.sub ? (
                      <Text style={{ color: MUTED, fontSize: 12, marginTop: 2, fontFamily: "REM_REGULAR" }}>{s.sub}</Text>
                    ) : null}
                  </View>
                ) : (
                  <View>
                    <Text style={{ color: INK, fontSize: 28, fontFamily: "REM_BOLD" }}>{s.value}</Text>
                    <Text style={{ color: MUTED, fontSize: 12, fontFamily: "REM_REGULAR" }}>{s.label}</Text>
                  </View>
                )}
              </Pressable>
            ))}
          </View>
        </View>

        <View>
          <SectionTitle>{t("official.manage")}</SectionTitle>
          <View style={{ gap: 10 }}>
            {ACTIONS.map((a) => (
              <Pressable
                key={a.key}
                onPress={() => go(a.route)}
                style={{ backgroundColor: "#fff", borderRadius: 32, paddingVertical: 10, paddingLeft: 10, paddingRight: 16, flexDirection: "row", alignItems: "center", gap: 12 }}
              >
                <View style={{ width: 48, height: 48, borderRadius: 24, backgroundColor: INK, alignItems: "center", justifyContent: "center" }}>
                  <Ionicons name={a.icon} size={24} color={GOLD} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text numberOfLines={1} style={{ color: INK, fontSize: 14, fontFamily: "REM_BOLD" }}>
                    {t(`official.actions.${a.key}.label`, { defaultValue: a.label })}
                  </Text>
                  <Text numberOfLines={1} style={{ color: MUTED, fontSize: 11, marginTop: 2, fontFamily: "REM_REGULAR" }}>
                    {t(`official.actions.${a.key}.sub`, { defaultValue: a.sub })}
                  </Text>
                </View>
                <Ionicons name="chevron-forward" size={18} color={MUTED} />
              </Pressable>
            ))}
          </View>
        </View>

        <View>
          <SectionTitle>{t("official.recentActivity")}</SectionTitle>
          <View style={{ backgroundColor: "#fff", borderRadius: 24, paddingVertical: 4, paddingHorizontal: 14 }}>
            {d.activity.length === 0 ? (
              <Text style={{ color: MUTED, fontSize: 12, textAlign: "center", paddingVertical: 20, fontFamily: "REM_REGULAR" }}>
                {t("official.noActivity")}
              </Text>
            ) : (
              d.activity.map((a, i) => (
                <View
                  key={a.id}
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    gap: 12,
                    paddingVertical: 12,
                    borderBottomWidth: i === d.activity.length - 1 ? 0 : 1,
                    borderBottomColor: "#F5E6BE",
                  }}
                >
                  <View style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: a.color, alignItems: "center", justifyContent: "center" }}>
                    <Ionicons name={a.icon} size={18} color={INK} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={{ color: INK, fontSize: 13, fontFamily: "REM_BOLD" }}>{activityText(a, t)}</Text>
                    <Text style={{ color: MUTED, fontSize: 11, marginTop: 1, fontFamily: "REM_REGULAR" }}>
                      {timeAgo(a.at, now, t)}
                    </Text>
                  </View>
                </View>
              ))
            )}
          </View>
        </View>
      </View>
    </ScrollView>
  );
}