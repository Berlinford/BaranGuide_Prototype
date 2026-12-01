import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import { Text, View } from "react-native";
import StarRating from "../../components/StarRating";
import { Card, EmptyState, FilterTabs, INK, MUTED, Page } from "../../components/ui";
import { useCached } from "../../lib/offline";
import { supabase } from "../../lib/supabase";

type Rating = {
  id: string;
  kind: "request" | "sos" | "report";
  item_label: string | null;
  official_name: string | null;
  rating: number;
  comment: string | null;
  created_at: string;
};

const FILTERS = ["all", "request", "report", "sos"] as const;
type Filter = (typeof FILTERS)[number];

export default function OfficialFeedback() {
  const { t, i18n } = useTranslation();
  const locale = i18n.language === "fil" ? "fil-PH" : "en-PH";

  const [filter, setFilter] = useState<Filter>("all");
  const [refreshing, setRefreshing] = useState(false);

  const { data, loading, offline, refresh } = useCached<Rating[]>("official-feedback", async () => {
    const { data, error } = await supabase
      .from("feedback")
      .select("id, kind, item_label, official_name, rating, comment, created_at")
      .order("created_at", { ascending: false })
      .limit(200);
    if (error) throw error;
    return (data ?? []) as Rating[];
  });

  // reload every time this screen is opened
  useFocusEffect(
    useCallback(() => {
      refresh();
    }, [refresh])
  );

  const onRefresh = async () => {
    setRefreshing(true);
    await refresh();
    setRefreshing(false);
  };

  const shown = (data ?? []).filter((r) => filter === "all" || r.kind === filter);
  const total = shown.length;
  const average = total ? shown.reduce((sum, r) => sum + r.rating, 0) / total : 0;
  const countOf = (stars: number) => shown.filter((r) => r.rating === stars).length;

  const labels: Record<Filter, string> = {
    all: t("officialFeedback.filters.all"),
    request: t("officialFeedback.filters.request"),
    report: t("officialFeedback.filters.report"),
    sos: t("officialFeedback.filters.sos"),
  };

  return (
    <Page
      title={t("officialFeedback.title")}
      variant="official"
      backTo="/official-home"
      refreshing={refreshing}
      onRefresh={onRefresh}
    >
      <FilterTabs options={FILTERS} value={filter} onChange={setFilter} labels={labels} />

      {offline && (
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

      {loading ? (
        <Text style={{ color: INK, textAlign: "center", fontFamily: "REM_REGULAR" }}>{t("common.loading")}</Text>
      ) : shown.length === 0 ? (
        <EmptyState
          icon="star-outline"
          title={t("officialFeedback.emptyTitle")}
          sub={t("officialFeedback.emptySub")}
        />
      ) : (
        <>
          {/* Summary */}
          <Card style={{ gap: 12 }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 16 }}>
              <View style={{ alignItems: "center", gap: 4 }}>
                <Text style={{ color: INK, fontSize: 36, fontFamily: "REM_BOLD" }}>{average.toFixed(1)}</Text>
                <StarRating rating={Math.round(average)} size={16} />
                <Text style={{ color: MUTED, fontSize: 11, fontFamily: "REM_REGULAR" }}>
                  {total === 1 ? t("officialFeedback.ratingsOne") : t("officialFeedback.ratingsMany", { n: total })}
                </Text>
              </View>

              <View style={{ flex: 1, gap: 4 }}>
                {[5, 4, 3, 2, 1].map((stars) => {
                  const c = countOf(stars);
                  const pct = total ? (c / total) * 100 : 0;
                  return (
                    <View key={stars} style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                      <Text style={{ width: 10, color: MUTED, fontSize: 11, fontFamily: "REM_BOLD" }}>{stars}</Text>
                      <Ionicons name="star" size={11} color="#FF9A4D" />
                      <View style={{ flex: 1, height: 8, borderRadius: 4, backgroundColor: "#F5E6BE" }}>
                        <View
                          style={{ width: `${pct}%` as any, height: 8, borderRadius: 4, backgroundColor: "#FF9A4D" }}
                        />
                      </View>
                      <Text style={{ width: 22, textAlign: "right", color: MUTED, fontSize: 11, fontFamily: "REM_REGULAR" }}>
                        {c}
                      </Text>
                    </View>
                  );
                })}
              </View>
            </View>
          </Card>

          {/* Each rating */}
          {shown.map((r) => (
            <Card key={r.id} style={{ gap: 8 }}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
                <View
                  style={{
                    width: 40,
                    height: 40,
                    borderRadius: 20,
                    backgroundColor: r.kind === "sos" ? "#FFC9B8" : r.kind === "report" ? "#FFD9A8" : "#FFD966",
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <Ionicons name={r.kind === "sos" ? "warning-outline" : "document-text-outline"} size={20} color={INK} />
                  <Ionicons
                    name={r.kind === "sos" ? "warning-outline" : r.kind === "report" ? "megaphone-outline" : "document-text-outline"} size={20}color={INK}
                    />
                </View>
                <View style={{ flex: 1 }}>
                  <Text numberOfLines={2} style={{ color: INK, fontSize: 14, fontFamily: "REM_BOLD" }}>
                    {r.item_label ?? ""}
                  </Text>
                  <Text numberOfLines={1} style={{ color: MUTED, fontSize: 11, fontFamily: "REM_REGULAR" }}>
                    {t("officialFeedback.servedBy", { name: r.official_name || t("officialFeedback.staff") })}
                  </Text>
                </View>
              </View>

              <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
                <StarRating rating={r.rating} size={18} />
                <Text style={{ color: MUTED, fontSize: 11, fontFamily: "REM_REGULAR" }}>
                  {new Date(r.created_at).toLocaleDateString(locale, { month: "short", day: "numeric", year: "numeric" })}
                </Text>
              </View>

              {r.comment ? (
                <View style={{ backgroundColor: "#FFF1C7", borderRadius: 16, padding: 12 }}>
                  <Text style={{ color: INK, fontSize: 13, fontFamily: "REM_REGULAR" }}>{r.comment}</Text>
                </View>
              ) : null}
            </Card>
          ))}
        </>
      )}
    </Page>
  );
}