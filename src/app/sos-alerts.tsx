import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect } from "expo-router";
import type { TFunction } from "i18next";
import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Alert, Linking, Text, View } from "react-native";
import {
  ActionButton,
  Card,
  Chip,
  EmptyState,
  FilterTabs,
  INK,
  MUTED,
  Page,
  RED,
  StatusChip,
} from "../../components/ui";
import { useCached } from "../../lib/offline";
import { supabase } from "../../lib/supabase";

type Status = "Active" | "Responding" | "Resolved";

type Sos = {
  id: string;
  ref: string;
  type: string;
  resident_name: string | null;
  contact: string | null;
  address: string | null;
  lat: number | null;
  lng: number | null;
  note: string | null;
  status: Status;
  responder: string | null;
  created_at: string;
};

const TABS = ["Active", "Resolved"] as const;
type Tab = (typeof TABS)[number];

const TYPE_ICON: Record<string, keyof typeof Ionicons.glyphMap> = {
  Medical: "medkit-outline",
  Fire: "flame-outline",
  Crime: "shield-outline",
  Disaster: "water-outline",
  Other: "alert-circle-outline",
};

function ago(iso: string, t: TFunction) {
  const mins = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 60000));
  if (mins < 1) return t("time.justNow");
  if (mins < 60) return t("time.min", { n: mins });
  const h = Math.floor(mins / 60);
  if (mins < 1440) return t(h === 1 ? "time.hr" : "time.hrs", { n: h });
  const d = Math.floor(mins / 1440);
  return t(d === 1 ? "time.day" : "time.days", { n: d });
}

export default function SosAlerts() {
  const { t } = useTranslation();
  const [tab, setTab] = useState<Tab>("Active");
  const [refreshing, setRefreshing] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [, setTick] = useState(0); // re-renders so "2 min ago" stays current

  const { data, loading, offline, refresh } = useCached<Sos[]>("sos-alerts", async () => {
    const { data, error } = await supabase
      .from("sos_alerts")
      .select("id, ref, type, resident_name, contact, address, lat, lng, note, status, responder, created_at")
      .order("created_at", { ascending: false })
      .limit(100);
    if (error) throw error;
    return (data ?? []) as Sos[];
  });

  useFocusEffect(
    useCallback(() => {
      refresh();
    }, [refresh])
  );

  // live updates + a backup refresh every 20 seconds
  useEffect(() => {
    const channel = supabase
      .channel("sos-alerts-live")
      .on("postgres_changes", { event: "*", schema: "public", table: "sos_alerts" }, () => refresh())
      .subscribe();
    const poll = setInterval(() => {
      refresh();
      setTick((n) => n + 1);
    }, 20000);
    return () => {
      supabase.removeChannel(channel);
      clearInterval(poll);
    };
  }, [refresh]);

  const onRefresh = async () => {
    setRefreshing(true);
    await refresh();
    setRefreshing(false);
  };

  const items = data ?? [];
  const live = items.filter((i) => i.status !== "Resolved");
  const counts: Record<Tab, number> = { Active: live.length, Resolved: items.length - live.length };

  const shown =
    tab === "Active"
      ? [...live].sort((a, b) =>
          a.status === b.status
            ? new Date(a.created_at).getTime() - new Date(b.created_at).getTime() // longest waiting first
            : a.status === "Active"
            ? -1
            : 1
        )
      : items.filter((i) => i.status === "Resolved");

  const setStatus = async (id: string | number, status: "Responding" | "Resolved") => {
    setBusyId(String(id));
    const { error } = await supabase.rpc("set_sos_status", {
      target: String(id),
      new_status: status,
    });
    setBusyId(null);

    if (error) {
      Alert.alert(t("officialSos.updateFail"), error.message);
      return;
    }

    refresh();
  };

  const openMap = (s: Sos) => {
    const query =
      s.lat != null && s.lng != null ? `${s.lat},${s.lng}` : encodeURIComponent(s.address ?? "");
    Linking.openURL(`https://www.google.com/maps/search/?api=1&query=${query}`).catch(() =>
      Alert.alert(t("officialSos.cantOpenMaps"))
    );
  };

  const resolve = (s: Sos) =>
    Alert.alert(
      t("officialSos.resolveQ"),
      t("officialSos.resolveBody", { ref: s.ref, name: s.resident_name ?? t("officialSos.thisResident") }),
      [
        { text: t("common.cancel"), style: "cancel" },
        { text: t("officialSos.resolve"), onPress: () => setStatus(s.id, "Resolved") },
      ]
    );

  return (
    <Page title={t("officialSos.title")} variant="official" refreshing={refreshing} onRefresh={onRefresh}>
      <FilterTabs options={TABS} value={tab} onChange={setTab} counts={counts} />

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
          {t("officialSos.offline")}
        </Text>
      )}

      {loading ? (
        <Text style={{ color: INK, textAlign: "center", fontFamily: "REM_REGULAR" }}>{t("common.loading")}</Text>
      ) : shown.length === 0 ? (
        <EmptyState
          icon="shield-checkmark-outline"
          title={tab === "Active" ? t("officialSos.emptyActive") : t("officialSos.emptyResolved")}
          sub={tab === "Active" ? t("officialSos.emptyActiveSub") : undefined}
        />
      ) : (
        shown.map((s) => {
          const urgent = s.status === "Active";
          const busy = busyId === s.id;
          return (
            <Card key={s.id} style={{ gap: 10, borderWidth: urgent ? 2 : 0, borderColor: RED }}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
                <View
                  style={{
                    width: 44,
                    height: 44,
                    borderRadius: 22,
                    backgroundColor: urgent ? RED : "#FFD9A8",
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <Ionicons name={TYPE_ICON[s.type] ?? "alert-circle-outline"} size={22} color={urgent ? "#fff" : INK} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text numberOfLines={1} style={{ color: INK, fontSize: 15, fontFamily: "REM_BOLD" }}>
                    {t(`emergencyTypes.${s.type}`, { defaultValue: s.type })} · {s.resident_name ?? t("official.unknownResident")}
                  </Text>
                  <Text style={{ color: MUTED, fontSize: 11, fontFamily: "REM_REGULAR" }}>
                    {s.ref} · {ago(s.created_at, t)}
                  </Text>
                </View>
                <StatusChip status={s.status} />
              </View>

              <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
                <Ionicons name="location-outline" size={14} color={MUTED} />
                <Text style={{ flex: 1, color: MUTED, fontSize: 12, fontFamily: "REM_REGULAR" }}>
                  {s.address || (s.lat != null ? t("officialSos.gpsOnly") : t("officialSos.noLocation"))}
                </Text>
              </View>

              {s.note ? (
                <View style={{ flexDirection: "row", gap: 6 }}>
                  <Ionicons name="chatbox-ellipses-outline" size={14} color={MUTED} style={{ marginTop: 2 }} />
                  <Text style={{ flex: 1, color: INK, fontSize: 12, fontFamily: "REM_REGULAR" }}>{s.note}</Text>
                </View>
              ) : null}

              {s.responder && (
                <Chip label={t("officialSos.responder", { name: s.responder })} bg="#FFF1C2" text="#6B4A00" />
              )}

              {s.status !== "Resolved" && (
                <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                  {s.contact ? (
                    <ActionButton
                      label={t("officialSos.call")}
                      icon="call-outline"
                      tone="dark"
                      onPress={() => Linking.openURL(`tel:${s.contact}`)}
                    />
                  ) : null}
                  {(s.lat != null || s.address) && (
                    <ActionButton
                      label={t("officialSos.navigate")}
                      icon="navigate-outline"
                      tone="ghost"
                      onPress={() => openMap(s)}
                    />
                  )}
                  {s.status === "Active" ? (
                    <ActionButton
                      label={t("officialSos.responding")}
                      icon="walk-outline"
                      tone="danger"
                      disabled={busy}
                      onPress={() => setStatus(s.id, "Responding")}
                    />
                  ) : (
                    <ActionButton
                      label={t("officialSos.resolved")}
                      icon="checkmark-done-outline"
                      tone="success"
                      disabled={busy}
                      onPress={() => resolve(s)}
                    />
                  )}
                </View>
              )}
            </Card>
          );
        })
      )}
    </Page>
  );
}