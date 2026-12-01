import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Image, ImageSourcePropType, Modal, Pressable, RefreshControl, ScrollView, Text, View } from "react-native";
import AnnouncementCard, { NewsCard, Post } from "../../components/AnnouncementCard";
import { useAuth } from "../../context/AuthContext";
import { setLanguage } from "../../lib/i18n";
import { useUnreadCount } from "../../lib/notifications";
import { useCached } from "../../lib/offline";
import { supabase } from "../../lib/supabase";

const ORANGE = ["#FFD966", "#FF9A4D"] as const;
const RED = ["#7F1D1D", "#DC2626"] as const;

const R = { fontFamily: "REM_REGULAR" } as const;
const B = { fontFamily: "REM_BOLD" } as const;

type ActiveRequest = { id: string; ref: string; doc_type: string; status: string; created_at: string } | null;

const PROGRESS: Record<string, string> = { Submitted: "33%", Processing: "66%", Ready: "100%" };

function ActiveRequestCard({ r, onPress }: { r: NonNullable<ActiveRequest>; onPress: () => void }) {
  const { t } = useTranslation();
  const ready = r.status === "Ready";
  const rejected = r.status === "Rejected";
  const finished = ready || rejected;
  const color = rejected ? "#7A1F00" : ready ? "#14532D" : "#3B2300";

  const content = (
    <View style={{ gap: 4 }}>
      <Ionicons
        name="folder-open"
        size={84}
        color={ready ? "#14532D" : "#3B2300"}
        style={{ position: "absolute", right: -4, bottom: -8, opacity: 0.9 }}
      />

      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
        <Text style={{ color: "#3B2300", fontSize: 15, fontFamily: "REM_BOLD" }}>
          {finished ? t("home.latestRequest") : t("home.activeRequest")}
        </Text>
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            gap: 4,
            backgroundColor: "rgba(255,255,255,0.6)",
            borderRadius: 10,
            paddingHorizontal: 8,
            paddingVertical: 2,
          }}
        >
          {ready ? <Ionicons name="checkmark-circle" size={13} color={color} /> : null}
          {rejected ? <Ionicons name="close-circle" size={13} color={color} /> : null}
          <Text style={{ color, fontSize: 11, fontFamily: "REM_BOLD" }}>
            {t(`status.${r.status}`, { defaultValue: r.status })}
          </Text>
        </View>
      </View>

      <Text style={{ color: "#3B2300", fontSize: 15, fontFamily: "REM_BOLD", marginTop: 10 }}>
        {t(`docTypes.${r.doc_type}`, { defaultValue: r.doc_type })}
      </Text>
      <Text style={{ color, fontSize: 11, fontFamily: "REM_REGULAR", maxWidth: "70%" }}>
        {r.ref} · {t(`statusText.${r.status}`, { defaultValue: r.status })}
      </Text>

      {!rejected && (
        <View style={{ backgroundColor: "rgba(255,255,255,0.5)", height: 12, borderRadius: 6, marginTop: 8 }}>
          <View
            style={{
              backgroundColor: ready ? "#4CAF6A" : "#FF9F0A",
              height: 12,
              borderRadius: 6,
              width: (PROGRESS[r.status] ?? "33%") as any,
            }}
          />
        </View>
      )}
    </View>
  );

  return (
    <Pressable onPress={onPress}>
      {finished ? (
        <View
          style={{ borderRadius: 24, padding: 16, overflow: "hidden", backgroundColor: ready ? "#CDEFD3" : "#FDE2E0" }}
        >
          {content}
        </View>
      ) : (
        <Gradient style={{ borderRadius: 24, padding: 16, overflow: "hidden" }}>{content}</Gradient>
      )}
    </Pressable>
  );
}

function Gradient({ children, style }: any) {
  return (
    <LinearGradient colors={ORANGE} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={style}>
      {children}
    </LinearGradient>
  );
}

function LangToggle({ value, onChange }: { value: "ENG" | "FIL"; onChange: (v: "ENG" | "FIL") => void }) {
  return (
    <View
      style={{
        flexDirection: "row",
        alignSelf: "flex-start",
        backgroundColor: "rgba(255,140,75,0.55)",
        borderRadius: 14,
        padding: 2,
      }}
    >
      {(["ENG", "FIL"] as const).map((l) => (
        <Pressable
          key={l}
          onPress={() => onChange(l)}
          style={{
            paddingHorizontal: 14,
            paddingVertical: 3,
            borderRadius: 12,
            backgroundColor: value === l ? "#fff" : "transparent",
          }}
        >
          <Text style={{ color: "#3B2300", fontSize: 11, fontFamily: "REM_BOLD" }}>{l}</Text>
        </Pressable>
      ))}
    </View>
  );
}

function HeaderArt() {
  return (
    <>
      <View
        style={{
          position: "absolute",
          right: 96,
          top: 58,
          width: 58,
          height: 58,
          borderRadius: 29,
          backgroundColor: "rgba(255,255,255,0.55)",
        }}
      />
      <Image
        source={require("@/assets/images/Baranguide.png")}
        resizeMode="contain"
        style={{ position: "absolute", right: -50, bottom: -95, width: 250, height: 320 }}
      />
    </>
  );
}

function ActionCard({
  title,
  image,
  onPress,
}: {
  title: string;
  image: ImageSourcePropType;
  onPress: () => void;
}) {
  return (
    <Pressable style={{ flex: 1 }} onPress={onPress}>
      <Gradient style={{ borderRadius: 24, padding: 16, height: 100, justifyContent: "flex-end", overflow: "hidden" }}>
        <Image
          source={image}
          resizeMode="contain"
          style={{ position: "absolute", right: -6, top: 4, width: 92, height: 92 }}
        />
        <Text style={{ color: "#3B2300", fontSize: 15, fontFamily: "REM_BOLD", maxWidth: "62%" }}>{title}</Text>
      </Gradient>
    </Pressable>
  );
}

export default function Home() {
  const router = useRouter();
  const { t, i18n } = useTranslation();
  const { userId } = useAuth();
  const unread = useUnreadCount(userId);
  const [showEvents, setShowEvents] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const posts = useCached<Post[]>("announcements", async () => {
    const { data, error } = await supabase
      .from("announcements")
      .select("id, category, title, body, location, urgent, event_date, event_time, image_path, created_at")
      .order("created_at", { ascending: false });
    if (error) throw error;
    return (data ?? []) as Post[];
  });

  const profile = useCached<{ full_name: string | null }>(
    userId ? `home-profile:${userId}` : null,
    async () => {
      const { data, error } = await supabase
        .from("profiles")
        .select("full_name")
        .eq("id", userId!)
        .single();
      if (error) throw error;
      return data;
    }
  );

  const request = useCached<ActiveRequest>(userId ? `home-latest-request:${userId}` : null, async () => {
    const { data, error } = await supabase
      .from("document_requests")
      .select("id, ref, doc_type, status, created_at")
      .eq("user_id", userId!)
      .order("created_at", { ascending: false })
      .limit(1);
    if (error) throw error;
    return data?.[0] ?? null;
  });

  const waiting = useCached<number>(userId ? `rate-waiting:${userId}` : null, async () => {
    const [req, rep, sos, given] = await Promise.all([
      supabase.from("document_requests").select("id").eq("user_id", userId!).eq("status", "Ready"),
      supabase.from("incident_reports").select("id").eq("user_id", userId!).eq("status", "Resolved"),
      supabase.from("sos_alerts").select("id").eq("user_id", userId!).eq("status", "Resolved"),
      supabase.from("feedback").select("kind, item_id").eq("user_id", userId!),
    ]);
    const failed = [req, rep, sos, given].find((r) => r.error);
    if (failed?.error) throw failed.error;

    const rated = new Set((given.data ?? []).map((f) => `${f.kind}:${f.item_id}`));
    const left = (kind: string, rows: { id: string }[] | null) =>
      (rows ?? []).filter((r) => !rated.has(`${kind}:${r.id}`)).length;

    return left("request", req.data) + left("report", rep.data) + left("sos", sos.data);
  });

  useEffect(() => {
    if (!userId) return;
    const channel = supabase
      .channel(`home-latest-request:${userId}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "document_requests", filter: `user_id=eq.${userId}` },
        () => {
          request.refresh();
          waiting.refresh();
        }
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [userId, request.refresh, waiting.refresh]);

  const refreshAll = useCallback(async () => {
    await Promise.all([posts.refresh(), profile.refresh(), request.refresh(), waiting.refresh()]);
  }, [posts.refresh, profile.refresh, request.refresh, waiting.refresh]);

  useFocusEffect(
    useCallback(() => {
      refreshAll();
    }, [refreshAll])
  );

  const onRefresh = async () => {
    setRefreshing(true);
    await refreshAll();
    setRefreshing(false);
  };

  const all = posts.data ?? [];
  const news = all
    .filter((p) => p.category !== "Event")
    .sort(
      (a, b) =>
        Number(b.urgent) - Number(a.urgent) ||
        new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
    )
    .slice(0, 10);
  const events = all.filter((p) => p.category === "Event" && p.event_date);

  const fullName = profile.data?.full_name?.trim() || t("home.resident");

  const active = request.data;
  const waitingCount = waiting.data ?? 0;

  return (
    <ScrollView
      className="flex-1 bg-cream"
      contentContainerStyle={{ paddingBottom: 110 }}
      showsVerticalScrollIndicator={false}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
    >

      <View
        style={{
          borderBottomLeftRadius: 24,
          borderBottomRightRadius: 24,
          backgroundColor: "#FFB85C",
          shadowColor: "#000",
          shadowOffset: { width: 0, height: 4 },
          shadowOpacity: 0.25,
          shadowRadius: 6,
          elevation: 8,
          zIndex: 1,
        }}
      >

        <LinearGradient
          colors={["#FFD966", "#FFB95A"]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 0 }}
          style={{ position: "absolute", top: -600, left: 0, right: 0, height: 600 }}
        />

        <Gradient
          style={{
            paddingTop: 48,
            paddingHorizontal: 16,
            paddingBottom: 24,
            minHeight: 170,
            borderBottomLeftRadius: 24,
            borderBottomRightRadius: 24,
            overflow: "hidden",
          }}
        >
          <HeaderArt />

          <Pressable
            onPress={() => router.navigate("/notifications")}
            hitSlop={10}
            style={{ position: "absolute", top: 48, right: 16 }}
          >
            <Ionicons name="notifications" size={26} color="#3B2300" />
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

          <LangToggle
            value={i18n.language === "fil" ? "FIL" : "ENG"}
            onChange={(v) => setLanguage(v === "FIL" ? "fil" : "en")}
          />

          <Text style={[R, { color: "#3B2300", fontSize: 15, marginTop: 14 }]}>{t("home.welcome")}</Text>
          <Text style={[B, { color: "#3B2300", fontSize: 28, maxWidth: "62%" }]} numberOfLines={1}>
            {fullName}!
          </Text>
          <Text style={[R, { color: "#3B2300", fontSize: 11, maxWidth: "48%", marginTop: 2 }]}>
            Barangay Bagong Anyo, Liliw, Laguna
          </Text>
        </Gradient>
      </View>

      <View className="px-4 mt-4" style={{ gap: 12 }}>
        <View className="flex-row" style={{ gap: 12 }}>
          <ActionCard
            title={t("home.documentRequest")}
            image={require("@/assets/images/request.png")}
            onPress={() => router.push("/document-request")}
          />
          <ActionCard
            title={t("home.reportIncident")}
            image={require("@/assets/images/report.png")}
            onPress={() => router.push("/report-incident")}
          />
        </View>

        <Pressable onPress={() => router.push("/sos")}>
          <LinearGradient
            colors={RED}
            start={{ x: 0.5, y: 0 }}
            end={{ x: 0.5, y: 1 }}
            style={{ borderRadius: 24, padding: 16, height: 110, justifyContent: "flex-end", overflow: "hidden" }}
          >
            <Ionicons name="wifi" size={62} color="#fff" style={{ position: "absolute", right: 46, top: 4 }} />
            <Text
              style={{
                position: "absolute",
                right: 14,
                bottom: -4,
                color: "#fff",
                fontSize: 66,
                lineHeight: 76,
                fontFamily: "REM_BOLD",
              }}
            >
              SOS
            </Text>
            <Text style={[B, { color: "#fff", fontSize: 15 }]}>{t("home.emergencySos")}</Text>
          </LinearGradient>
        </Pressable>

        {active && <ActiveRequestCard r={active} onPress={() => router.navigate("/requests")} />}

        <Pressable onPress={() => router.push("/feedback" as any)}>
          <Gradient
            style={{
              borderRadius: 24,
              padding: 16,
              flexDirection: "row",
              alignItems: "center",
              gap: 12,
              overflow: "hidden",
            }}
          >
            <View>
              <Ionicons name="star-outline" size={28} color="#3B2300" />
              {waitingCount > 0 && (
                <View
                  style={{
                    position: "absolute",
                    top: -6,
                    right: -8,
                    minWidth: 18,
                    height: 18,
                    borderRadius: 9,
                    paddingHorizontal: 4,
                    backgroundColor: "#D92D20",
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <Text style={{ color: "#fff", fontSize: 10, fontFamily: "REM_BOLD" }}>
                    {waitingCount > 9 ? "9+" : waitingCount}
                  </Text>
                </View>
              )}
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[B, { color: "#3B2300", fontSize: 15 }]}>{t("home.rateService")}</Text>
              <Text style={[R, { color: "#3B2300", fontSize: 11 }]}>
                {waitingCount > 0 ? t("home.rateWaiting", { n: waitingCount }) : t("home.rateServiceSub")}
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color="#3B2300" />
          </Gradient>
        </Pressable>

        <View className="flex-row justify-between items-center mt-2" style={{ paddingBottom: 4 }}>
          <Text className="text-ink text-base" style={B}>{t("home.announcements")}</Text>
          <Pressable onPress={() => router.push("/announcements")}>
            <Text className="text-orange-700 text-sm" style={B}>{t("home.seeAll")}</Text>
          </Pressable>
        </View>
      </View>

      <Modal
        visible={showEvents}
        transparent
        statusBarTranslucent
        animationType="fade"
        onRequestClose={() => setShowEvents(false)}
      >
        <View style={{ flex: 1, backgroundColor: "rgba(0,0,0,0.5)", justifyContent: "center", paddingHorizontal: 20 }}>
          <Pressable
            style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }}
            onPress={() => setShowEvents(false)}
          />

          <View style={{ height: "75%", backgroundColor: "#FFF3CC", borderRadius: 28, padding: 20 }}>
            <View className="flex-row items-center mb-4">
              <Pressable onPress={() => setShowEvents(false)} style={{ width: 40 }}>
                <Ionicons name="chevron-back" size={28} color="#3B2300" />
              </Pressable>
              <Text className="text-ink text-lg flex-1 text-center" style={B}>{t("home.upcomingEvents")}</Text>
              <View style={{ width: 40 }} />
            </View>

            <ScrollView contentContainerStyle={{ gap: 12, paddingBottom: 8 }} showsVerticalScrollIndicator={false}>
              {events.length === 0 ? (
                <Text className="text-ink text-center" style={R}>{t("home.noEvents")}</Text>
              ) : (
                events.map((e) => <AnnouncementCard key={e.id} post={e} compact />)
              )}
            </ScrollView>
          </View>
        </View>
      </Modal>

      {posts.offline && (
        <Text
          style={{
            color: "#7A3E00",
            backgroundColor: "#FFD9A8",
            borderRadius: 16,
            padding: 8,
            marginHorizontal: 16,
            marginBottom: 8,
            textAlign: "center",
            fontSize: 11,
            fontFamily: "REM_BOLD",
          }}
        >
          {t("home.offline")}
        </Text>
      )}

      {posts.loading ? (
        <Text className="text-ink text-center" style={R}>{t("home.loading")}</Text>
      ) : news.length === 0 ? (
        <Text className="text-ink text-center text-xs" style={R}>{t("home.noAnnouncements")}</Text>
      ) : (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ paddingHorizontal: 16, gap: 12 }}
        >
          {news.map((a) => (
            <NewsCard key={a.id} post={a} />
          ))}
        </ScrollView>
      )}

      <View className="px-4 mt-4" style={{ gap: 8 }}>
        <View className="flex-row justify-between items-center">
          <Text className="text-ink text-base" style={B}>{t("home.upcomingEvents")}</Text>
          <Pressable onPress={() => setShowEvents(true)}>
            <Text className="text-orange-700 text-sm" style={B}>{t("home.seeAll")}</Text>
          </Pressable>
        </View>

        {events.length === 0 ? (
          <Text className="text-ink text-xs" style={R}>{t("home.noEvents")}</Text>
        ) : (
          events.slice(0, 3).map((e) => <AnnouncementCard key={e.id} post={e} compact />)
        )}
      </View>
    </ScrollView>
  );
}