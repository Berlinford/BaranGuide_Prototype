import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import { Alert, Text, View } from "react-native";
import {
  ActionButton,
  EmptyState,
  FilterTabs,
  INK,
  MUTED,
  Page,
  StatusChip,
  statusStyle,
} from "../../components/ui";
import { useCached } from "../../lib/offline";
import { supabase } from "../../lib/supabase";

type Status = "Submitted" | "Processing" | "Ready";

const FILTERS = ["All", "Submitted", "Processing", "Ready"] as const;
type Filter = (typeof FILTERS)[number];

type Item = {
  id: string;
  ref: string;
  full_name: string;
  contact: string;
  address: string;
  doc_type: string;
  copies: number;
  purpose: string;
  status: Status;
  created_at: string;
};

export default function OfficialRequests() {
  const { t } = useTranslation();
  const [filter, setFilter] = useState<Filter>("All");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const { data, loading, offline, refresh } = useCached<Item[]>("official-requests", async () => {
    const { data, error } = await supabase
      .from("document_requests")
      .select("id, ref, full_name, contact, address, doc_type, copies, purpose, status, created_at")
      .order("created_at", { ascending: false });
    if (error) throw error;
    return (data ?? []) as Item[];
  });

  // reload every time this tab is opened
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

  const setStatus = async (id: string, status: "Processing" | "Ready") => {
    if (busyId) return;
    setBusyId(id);
    const { error } = await supabase.from("document_requests").update({ status }).eq("id", id);
    setBusyId(null);
    if (error) {
      Alert.alert(
        t("officialRequests.updateFail"),
        error.code ? error.message : t("officialRequests.needInternet")
      );
      return;
    }
    refresh();
  };

  const all = data ?? [];
  const shown = filter === "All" ? all : all.filter((r) => r.status === filter);
  const count = (s: Status) => all.filter((r) => r.status === s).length;
  const counts: Record<Filter, number> = {
    All: all.length,
    Submitted: count("Submitted"),
    Processing: count("Processing"),
    Ready: count("Ready"),
  };

  return (
    <Page title={t("officialRequests.title")} variant="official" refreshing={refreshing} onRefresh={onRefresh}>
      <FilterTabs options={FILTERS} value={filter} onChange={setFilter} counts={counts} />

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
          icon="document-text-outline"
          title={t("officialRequests.emptyTitle")}
          sub={
            filter === "All"
              ? t("officialRequests.emptyAll")
              : t("officialRequests.nothingMarked", { status: t(`status.${filter}`, { defaultValue: filter }) })
          }
        />
      ) : (
        shown.map((r) => {
          const date = new Date(r.created_at).toLocaleDateString("en-PH", {
            month: "short",
            day: "numeric",
            year: "numeric",
          });
          const busy = busyId === r.id;

          return (
            <View
              key={r.id}
              style={{ backgroundColor: "#fff", borderRadius: 24, overflow: "hidden", flexDirection: "row" }}
            >
              <View style={{ width: 8, backgroundColor: statusStyle(r.status).accent }} />
              <View style={{ flex: 1, padding: 14, gap: 8 }}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
                  <Ionicons name="document-text-outline" size={22} color={INK} />
                  <Text numberOfLines={1} style={{ flex: 1, color: INK, fontSize: 15, fontFamily: "REM_BOLD" }}>
                    {t(`docTypes.${r.doc_type}`, { defaultValue: r.doc_type })}
                  </Text>
                </View>

                <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                  <StatusChip status={r.status} />
                  <Text style={{ marginLeft: "auto", color: MUTED, fontSize: 11, fontFamily: "REM_REGULAR" }}>
                    {r.ref} · {date}
                  </Text>
                </View>

                <View style={{ gap: 2 }}>
                  <Text style={{ color: INK, fontSize: 13, fontFamily: "REM_BOLD" }}>{r.full_name}</Text>
                  <Text style={{ color: MUTED, fontSize: 12, fontFamily: "REM_REGULAR" }}>
                    {r.contact} · {r.address}
                  </Text>
                  <Text style={{ color: MUTED, fontSize: 12, fontFamily: "REM_REGULAR" }}>
                    {r.copies} {r.copies === 1 ? t("officialRequests.copy") : t("officialRequests.copies")} ·{" "}
                    {t("officialRequests.purpose")}: {r.purpose}
                  </Text>
                </View>

                {r.status !== "Ready" && (
                  <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10, marginTop: 4 }}>
                    {r.status === "Submitted" && (
                      <ActionButton
                        label={t("officialRequests.start")}
                        icon="play-outline"
                        disabled={busy}
                        onPress={() => setStatus(r.id, "Processing")}
                      />
                    )}
                    <ActionButton
                      label={t("officialRequests.ready")}
                      icon="checkmark-done-outline"
                      tone="success"
                      disabled={busy}
                      onPress={() => setStatus(r.id, "Ready")}
                    />
                  </View>
                )}
              </View>
            </View>
          );
        })
      )}
    </Page>
  );
}