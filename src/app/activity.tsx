import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Pressable, Text, View } from "react-native";
import DatePickerSheet from "../../components/DatePickerSheet";
import { EmptyState, FilterTabs, IconName, INK, MUTED, Page } from "../../components/ui";
import { useAuth } from "../../context/AuthContext";
import { ActivityItem, fetchActivity } from "../../lib/activity";
import {
  activeDays,
  ACTIVITY_FILTERS,
  ActivityFilter,
  applyFilter,
  dayHeading,
  groupByDay,
} from "../../lib/activityFilter";
import { useCached } from "../../lib/offline";

type Look = { icon: IconName; color: string };

const KIND_LOOK: Record<string, Look> = {
  request: { icon: "document-text-outline", color: "#FFD966" },
  report: { icon: "megaphone-outline", color: "#FFD9A8" },
  report_resolved: { icon: "checkmark-circle-outline", color: "#CDEFD3" },
  sos: { icon: "warning-outline", color: "#FFC9B8" },
  feedback: { icon: "star-outline", color: "#FFF1C2" },
};

// same icons and colors as the Notifications screen
const NOTE_LOOK: Record<string, Look> = {
  request_new: { icon: "document-text-outline", color: "#FFD966" },
  request_update: { icon: "document-text-outline", color: "#CDEFD3" },
  sos_new: { icon: "warning-outline", color: "#FFC9B8" },
  sos_update: { icon: "shield-checkmark-outline", color: "#FFD9A8" },
  announcement: { icon: "megaphone-outline", color: "#FFD9A8" },
  event: { icon: "calendar-outline", color: "#FFD966" },
  approval: { icon: "person-add-outline", color: "#FFF1C2" },
};
const FALLBACK_LOOK: Look = { icon: "notifications-outline", color: "#FFF1C2" };

const join = (...parts: (string | null | undefined)[]) => parts.filter(Boolean).join(" · ");

export default function Activity() {
  const router = useRouter();
  const { t, i18n } = useTranslation();
  const { userId, role } = useAuth();
  const official = role === "official";
  const locale = i18n.language === "fil" ? "fil-PH" : "en-PH";

  const [filter, setFilter] = useState<ActivityFilter>("all");
  const [picked, setPicked] = useState<Date | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const { data, loading, offline, refresh } = useCached<ActivityItem[]>(
    userId && role ? `activity:${role}:${userId}` : null,
    () => fetchActivity(userId!, role!)
  );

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

  const all = data ?? [];
  const now = new Date();
  const shown = applyFilter(all, filter, picked, now);
  const groups = groupByDay(shown);
  const busyDays = useMemo(() => activeDays(data ?? []), [data]);

  const onTab = (f: ActivityFilter) => {
    if (f === "date") {
      // always open the calendar, so the date can be changed
      if (picked) setFilter("date");
      setPickerOpen(true);
      return;
    }
    setFilter(f);
  };

  const onPickDate = (d: Date) => {
    setPicked(d);
    setFilter("date");
    setPickerOpen(false);
  };

  const labels: Record<ActivityFilter, string> = {
    all: t("activity.filters.all"),
    year: t("activity.filters.year"),
    month: t("activity.filters.month"),
    today: t("activity.filters.today"),
    date: picked
      ? picked.toLocaleDateString(locale, { month: "short", day: "numeric" })
      : t("activity.filters.date"),
  };

  // turns one stored fact into the words and icon shown on a card
  const describe = (a: ActivityItem): { title: string; sub: string; look: Look } => {
    const docLabel = (v?: string | null) => t(`docTypes.${v}`, { defaultValue: v ?? "" });
    const incidentLabel = (v?: string | null) => t(`incidentTypes.${v}`, { defaultValue: v ?? "" });

    switch (a.kind) {
      case "request":
        return { title: t("activity.request", { doc: docLabel(a.subject) }), sub: join(a.ref), look: KIND_LOOK.request };
      case "report":
        return { title: t("activity.report", { type: incidentLabel(a.subject) }), sub: join(a.ref), look: KIND_LOOK.report };
      case "report_resolved":
        return {
          title: t("activity.reportResolved"),
          sub: join(incidentLabel(a.subject), a.ref),
          look: KIND_LOOK.report_resolved,
        };
      case "sos":
        return {
          title: t("activity.sos"),
          sub: join(t(`emergencyTypes.${a.subject}`, { defaultValue: a.subject ?? "" }), a.ref),
          look: KIND_LOOK.sos,
        };
      case "feedback":
        return {
          title: official
            ? t("activity.ratingReceived", { n: a.rating ?? 0, defaultValue: "A resident rated your service {{n}}/5" })
            : t("activity.ratingSent", { n: a.rating ?? 0, defaultValue: "You rated a service {{n}}/5" }),
          sub: a.subject ?? "",
          look: KIND_LOOK.feedback,
      };
      default:
        return {
          title: a.title ?? t("activity.update"),
          sub: a.body ?? "",
          look: NOTE_LOOK[a.subject ?? ""] ?? FALLBACK_LOOK,
        };
    }
  };

  const timeOf = (iso: string) =>
    new Date(iso).toLocaleTimeString(locale, { hour: "numeric", minute: "2-digit" });

  const emptyTitle = filter === "all" ? t("activity.emptyAll") : t("activity.emptyPeriod");
  const emptySub =
    filter === "date" && picked
      ? t("activity.emptyDate", { date: picked.toLocaleDateString(locale, { month: "long", day: "numeric", year: "numeric" }) })
      : filter === "all"
      ? t("activity.emptyAllSub")
      : t("activity.emptyPeriodSub");

  return (
    <Page
      title={t("activity.title")}
      variant={official ? "official" : "resident"}
      backTo={official ? "/official-home" : "/profile"}
      refreshing={refreshing}
      onRefresh={onRefresh}
    >
      <FilterTabs options={ACTIVITY_FILTERS} value={filter} onChange={onTab} labels={labels} />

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
        <EmptyState icon="time-outline" title={emptyTitle} sub={emptySub} />
      ) : (
        <>
          <Text style={{ color: MUTED, fontSize: 12, fontFamily: "REM_REGULAR" }}>
            {shown.length === 1 ? t("activity.countOne") : t("activity.countMany", { n: shown.length })}
          </Text>

          {groups.map((g) => (
            <View key={g.key} style={{ gap: 10 }}>
              <Text style={{ color: INK, fontSize: 13, fontFamily: "REM_BOLD", marginLeft: 6, marginTop: 4 }}>
                {dayHeading(g.day, now, { today: t("activity.today"), yesterday: t("activity.yesterday") }, locale)}
              </Text>

              {g.items.map((a) => {
                const { title, sub, look } = describe(a);
                return (
                  <Pressable
                    key={a.id}
                    disabled={!a.route}
                    onPress={() => a.route && router.navigate(a.route as any)}
                    style={{
                      backgroundColor: "#fff",
                      borderRadius: 24,
                      padding: 14,
                      flexDirection: "row",
                      gap: 12,
                      alignItems: "center",
                    }}
                  >
                    <View
                      style={{
                        width: 44,
                        height: 44,
                        borderRadius: 22,
                        backgroundColor: look.color,
                        alignItems: "center",
                        justifyContent: "center",
                      }}
                    >
                      <Ionicons name={look.icon} size={22} color={INK} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={{ color: INK, fontSize: 14, fontFamily: "REM_BOLD" }}>{title}</Text>
                      {sub ? (
                        <Text numberOfLines={2} style={{ color: MUTED, fontSize: 12, marginTop: 1, fontFamily: "REM_REGULAR" }}>
                          {sub}
                        </Text>
                      ) : null}
                      <Text style={{ color: MUTED, fontSize: 11, marginTop: 4, fontFamily: "REM_REGULAR" }}>
                        {timeOf(a.at)}
                      </Text>
                    </View>
                    {a.route ? <Ionicons name="chevron-forward" size={16} color={MUTED} /> : null}
                  </Pressable>
                );
              })}
            </View>
          ))}
        </>
      )}

      <Text style={{ color: MUTED, fontSize: 11, textAlign: "center", fontFamily: "REM_REGULAR", marginTop: 6 }}>
        {t("activity.footnote")}
      </Text>

      <DatePickerSheet
        visible={pickerOpen}
        onClose={() => setPickerOpen(false)}
        title={t("activity.pickDate")}
        value={picked}
        onPick={onPickDate}
        marked={busyDays}
        locale={locale}
      />
    </Page>
  );
}