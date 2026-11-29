import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { ActivityIndicator, Alert, Image, Pressable, Text, View } from "react-native";
import {
  ActionButton,
  Card,
  Chip,
  EmptyState,
  FilterTabs,
  INK,
  MUTED,
  Page,
  StatusChip,
} from "../../components/ui";
import { useCached } from "../../lib/offline";
import { supabase } from "../../lib/supabase";

type Account = {
  id: string;
  full_name: string | null;
  email: string | null;
  contact: string | null;
  requested_role: "resident" | "official";
  position: string | null;
  id_number: string | null;
  birthdate: string | null;
  sex: string | null;
  civil_status: string | null;
  address: string | null;
  purok: string | null;
  status: "pending" | "approved" | "rejected";
  created_at: string;
};

const TABS = ["Pending", "Approved", "Rejected"] as const;
type Tab = (typeof TABS)[number];

const LABEL: Record<Account["status"], string> = {
  pending: "Pending",
  approved: "Approved",
  rejected: "Rejected",
};

function IdPhoto({ userId }: { userId: string }) {
  const { t } = useTranslation();
  const [url, setUrl] = useState<string | null>(null);
  const [state, setState] = useState<"loading" | "ok" | "none">("loading");

  useEffect(() => {
    let active = true;
    (async () => {
      const { data, error } = await supabase.storage.from("ids").createSignedUrl(`${userId}/id.jpg`, 300);
      if (!active) return;
      if (error || !data?.signedUrl) setState("none");
      else {
        setUrl(data.signedUrl);
        setState("ok");
      }
    })();
    return () => {
      active = false;
    };
  }, [userId]);

  if (state === "loading") return <ActivityIndicator color={INK} />;
  if (state === "none")
    return <Text style={{ color: MUTED, fontSize: 12, fontFamily: "REM_REGULAR" }}>{t("approvals.noIdPhoto")}</Text>;
  return (
    <Image
      source={{ uri: url! }}
      style={{ width: "100%", aspectRatio: 1.6, borderRadius: 16, backgroundColor: "#FFE0B0" }}
      resizeMode="contain"
    />
  );
}

function Line({ icon, text }: { icon: keyof typeof Ionicons.glyphMap; text: string }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
      <Ionicons name={icon} size={14} color={MUTED} />
      <Text style={{ flex: 1, color: INK, fontSize: 12, fontFamily: "REM_REGULAR" }}>{text}</Text>
    </View>
  );
}

export default function Approvals() {
  const { t, i18n } = useTranslation();
  const locale = i18n.language === "fil" ? "fil-PH" : "en-PH";
  const [tab, setTab] = useState<Tab>("Pending");
  const [openId, setOpenId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const { data, loading, offline, refresh } = useCached<Account[]>("approvals", async () => {
    const { data, error } = await supabase
      .from("profiles")
      .select(
        "id, full_name, email, contact, requested_role, position, id_number, birthdate, sex, civil_status, address, purok, status, created_at"
      )
      .order("created_at", { ascending: false })
      .limit(200);
    if (error) throw error;
    return (data ?? []) as Account[];
  });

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
  const count = (s: Account["status"]) => all.filter((a) => a.status === s).length;
  const counts: Record<Tab, number> = {
    Pending: count("pending"),
    Approved: count("approved"),
    Rejected: count("rejected"),
  };
  const shown = all.filter((a) => LABEL[a.status] === tab);
  const statusText = (status: string) => t(`approvals.status.${status.toLowerCase()}`, { defaultValue: status });
  const tabLabels = { Pending: statusText("Pending"), Approved: statusText("Approved"), Rejected: statusText("Rejected") };

  const review = (a: Account, approve: boolean) => {
    const name = a.full_name ?? a.email ?? t("approvals.thisUser");
    Alert.alert(
      approve ? t("approvals.approveQ") : t("approvals.rejectQ"),
      approve
        ? t("approvals.approveBody", { name, role: t(`approvals.${a.requested_role}`).toLowerCase() })
        : t("approvals.rejectBody", { name }),
      [
        { text: t("common.cancel"), style: "cancel" },
        {
          text: approve ? t("approvals.approve") : t("approvals.reject"),
          style: approve ? "default" : "destructive",
          onPress: async () => {
            if (busyId) return;
            setBusyId(a.id);
            const { error } = await supabase.rpc("review_account", { p_id: a.id, p_approve: approve });
            setBusyId(null);
            if (error) {
              Alert.alert(t("approvals.updateFail"), error.code ? error.message : t("approvals.needInternet"));
              return;
            }
            setOpenId(null);
            refresh();
          },
        },
      ]
    );
  };

  return (
    <Page title={t("approvals.title")} variant="official" refreshing={refreshing} onRefresh={onRefresh}>
      <FilterTabs options={TABS} value={tab} onChange={setTab} counts={counts} labels={tabLabels} />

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
          {t("approvals.offline")}
        </Text>
      )}

      {loading ? (
        <Text style={{ color: INK, textAlign: "center", fontFamily: "REM_REGULAR" }}>{t("common.loading")}</Text>
      ) : shown.length === 0 ? (
        <EmptyState
          icon="person-add-outline"
          title={
            tab === "Pending"
              ? t("approvals.emptyPending")
              : tab === "Approved"
              ? t("approvals.emptyApproved")
              : t("approvals.emptyRejected")
          }
          sub={tab === "Pending" ? t("approvals.emptyPendingSub") : undefined}
        />
      ) : (
        shown.map((a) => {
          const open = openId === a.id;
          const busy = busyId === a.id;
          const isOfficial = a.requested_role === "official";
          return (
            <Pressable key={a.id} onPress={() => setOpenId(open ? null : a.id)}>
              <Card style={{ gap: 8 }}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
                  <Ionicons
                    name={isOfficial ? "shield-checkmark-outline" : "person-outline"}
                    size={22}
                    color={INK}
                  />
                  <View style={{ flex: 1 }}>
                    <Text numberOfLines={1} style={{ color: INK, fontSize: 15, fontFamily: "REM_BOLD" }}>
                      {a.full_name ?? t("approvals.noName")}
                    </Text>
                    <Text numberOfLines={1} style={{ color: MUTED, fontSize: 11, fontFamily: "REM_REGULAR" }}>
                      {a.email}
                    </Text>
                  </View>
                  <Ionicons name={open ? "chevron-up" : "chevron-down"} size={18} color={MUTED} />
                </View>

                <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                  <StatusChip status={LABEL[a.status]} label={statusText(LABEL[a.status])} />
                  <Chip
                    label={isOfficial ? t("approvals.official") : t("approvals.resident")}
                    bg={isOfficial ? "#FFD9A8" : "#FFF1C2"}
                    text={isOfficial ? "#7A3E00" : "#6B4A00"}
                  />
                  <Text style={{ marginLeft: "auto", color: MUTED, fontSize: 11, fontFamily: "REM_REGULAR" }}>
                    {new Date(a.created_at).toLocaleDateString(locale, { month: "short", day: "numeric" })}
                  </Text>
                </View>

                {open && (
                  <View style={{ gap: 10, marginTop: 4, paddingTop: 12, borderTopWidth: 1, borderTopColor: "#F5E6BE" }}>
                    {a.contact ? <Line icon="call-outline" text={a.contact} /> : null}
                    {isOfficial ? (
                      <>
                        {a.position ? <Line icon="ribbon-outline" text={a.position} /> : null}
                        {a.id_number ? <Line icon="id-card-outline" text={t("approvals.officialId", { id: a.id_number })} /> : null}
                      </>
                    ) : (
                      <>
                        {a.birthdate ? <Line icon="calendar-outline" text={`${a.birthdate} · ${a.sex ?? ""} · ${a.civil_status ?? ""}`} /> : null}
                        {a.address ? <Line icon="home-outline" text={`${a.address}${a.purok ? ", " + a.purok : ""}`} /> : null}
                      </>
                    )}

                    <Text style={{ color: INK, fontSize: 12, fontFamily: "REM_BOLD" }}>{t("approvals.submittedId")}</Text>
                    <IdPhoto userId={a.id} />

                    {a.status === "pending" && (
                      <View style={{ flexDirection: "row", gap: 10 }}>
                        <ActionButton
                          label={t("approvals.reject")}
                          icon="close-outline"
                          tone="danger"
                          disabled={busy}
                          onPress={() => review(a, false)}
                        />
                        <ActionButton
                          label={t("approvals.approve")}
                          icon="checkmark-outline"
                          tone="success"
                          disabled={busy}
                          onPress={() => review(a, true)}
                        />
                      </View>
                    )}
                  </View>
                )}
              </Card>
            </Pressable>
          );
        })
      )}
    </Page>
  );
}