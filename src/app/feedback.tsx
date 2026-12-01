import { useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import { Alert, Text, TextInput, View } from "react-native";
import StarRating from "../../components/StarRating";
import { ActionButton, Card, EmptyState, INK, MUTED, Page, PLACEHOLDER, Sheet } from "../../components/ui";
import { useAuth } from "../../context/AuthContext";
import { useCached } from "../../lib/offline";
import { supabase } from "../../lib/supabase";

type Kind = "request" | "sos" | "report";

// one finished service the resident can rate
type Service = {
  kind: Kind;
  id: string;
  subject: string; // document type, emergency type or incident type, as stored (English)
  ref: string | null;
  official: string | null;
  rating: number | null; // null = not rated yet
};

// Get the finished services from the database
async function loadServices(userId: string): Promise<Service[]> {
  const list: Service[] = [];

  // 1. document requests that are Ready
  const requests = await supabase
    .from("document_requests")
    .select("id, ref, doc_type, handled_by_name")
    .eq("user_id", userId)
    .eq("status", "Ready");
  if (requests.error) throw requests.error;

  for (const r of requests.data ?? []) {
    list.push({ kind: "request", id: r.id, subject: r.doc_type, ref: r.ref, official: r.handled_by_name, rating: null });
  }

  // 2. incident reports that are Resolved
  const reports = await supabase
    .from("incident_reports")
    .select("id, ref, type, handled_by_name")
    .eq("user_id", userId)
    .eq("status", "Resolved");
  if (reports.error) throw reports.error;

  for (const r of reports.data ?? []) {
    list.push({ kind: "report", id: r.id, subject: r.type, ref: r.ref, official: r.handled_by_name, rating: null });
  }

  // 3. SOS alerts that are Resolved
  const sos = await supabase
    .from("sos_alerts")
    .select("id, ref, type, responder")
    .eq("user_id", userId)
    .eq("status", "Resolved");
  if (sos.error) throw sos.error;

  for (const s of sos.data ?? []) {
    list.push({ kind: "sos", id: s.id, subject: s.type, ref: s.ref, official: s.responder, rating: null });
  }

  // 4. ratings this resident already gave
  const given = await supabase.from("feedback").select("kind, item_id, rating").eq("user_id", userId);
  if (given.error) throw given.error;

  for (const service of list) {
    const match = (given.data ?? []).find((f) => f.kind === service.kind && f.item_id === service.id);
    if (match) service.rating = match.rating;
  }

  return list;
}

export default function Feedback() {
  const { t } = useTranslation();
  const { userId } = useAuth();

  const [picked, setPicked] = useState<Service | null>(null); // the service being rated
  const [stars, setStars] = useState(0);
  const [comment, setComment] = useState("");
  const [saving, setSaving] = useState(false);

  const { data, loading, offline, refresh } = useCached<Service[]>(
    userId ? `feedback:v2:${userId}` : null,
    () => loadServices(userId!)
  );

  // reload the list every time this screen is opened
  useFocusEffect(
    useCallback(() => {
      refresh();
    }, [refresh])
  );

  const services = data ?? [];
  const waiting = services.filter((s) => s.rating === null);
  const done = services.filter((s) => s.rating !== null);

  // builds the title when the screen draws, so it follows the chosen language
  const titleOf = (s: Service) => {
    const ref = s.ref ?? "";
    if (s.kind === "request") return `${t(`docTypes.${s.subject}`, { defaultValue: s.subject })} (${ref})`;
    if (s.kind === "sos")
      return t("rating.sosTitle", { type: t(`emergencyTypes.${s.subject}`, { defaultValue: s.subject }), ref });
    return t("rating.reportTitle", { type: t(`incidentTypes.${s.subject}`, { defaultValue: s.subject }), ref });
  };

  const servedBy = (s: Service | null) =>
    t("rating.servedBy", { name: s?.official ?? t("rating.staff") });

  function openRating(service: Service) {
    setPicked(service);
    setStars(0);
    setComment("");
  }

  function closeRating() {
    setPicked(null);
  }

  async function sendRating() {
    if (!picked || saving) return;

    if (stars === 0) {
      Alert.alert(t("rating.pickRating"), t("rating.pickRatingBody"));
      return;
    }

    setSaving(true);
    const { error } = await supabase.rpc("submit_feedback", {
      p_kind: picked.kind,
      p_item_id: picked.id,
      p_rating: stars,
      p_comment: comment.trim() || null,
    });
    setSaving(false);

    if (error) {
      // error.code is empty when the problem is the internet
      Alert.alert(t("rating.sendFail"), error.code ? error.message : t("rating.needInternet"));
      return;
    }

    closeRating();
    refresh();
    Alert.alert(t("rating.thanks"), t("rating.thanksBody"));
  }

  return (
    <Page title={t("rating.title")}>
      {offline && (
        <Text style={{ color: "#7A3E00", backgroundColor: "#FFD9A8", borderRadius: 16, padding: 8, textAlign: "center", fontSize: 11, fontFamily: "REM_BOLD" }}>
          {t("rating.offline")}
        </Text>
      )}

      {loading ? (
        <Text style={{ color: INK, textAlign: "center", fontFamily: "REM_REGULAR" }}>{t("common.loading")}</Text>
      ) : services.length === 0 ? (
        <EmptyState icon="star-outline" title={t("rating.emptyTitle")} sub={t("rating.emptySub")} />
      ) : (
        <>
          <Text style={{ color: INK, fontSize: 16, fontFamily: "REM_BOLD" }}>
            {t("rating.waiting", { n: waiting.length })}
          </Text>

          {waiting.length === 0 && (
            <Text style={{ color: MUTED, fontSize: 12, fontFamily: "REM_REGULAR" }}>{t("rating.caughtUp")}</Text>
          )}

          {waiting.map((s) => (
            <Card key={s.kind + s.id} style={{ gap: 6 }}>
              <Text style={{ color: INK, fontSize: 15, fontFamily: "REM_BOLD" }}>{titleOf(s)}</Text>
              <Text style={{ color: MUTED, fontSize: 12, fontFamily: "REM_REGULAR" }}>{servedBy(s)}</Text>
              <ActionButton label={t("rating.rate")} icon="star-outline" onPress={() => openRating(s)} />
            </Card>
          ))}

          {done.length > 0 && (
            <Text style={{ color: INK, fontSize: 16, fontFamily: "REM_BOLD", marginTop: 8 }}>
              {t("rating.rated", { n: done.length })}
            </Text>
          )}

          {done.map((s) => (
            <Card key={s.kind + s.id} style={{ gap: 6 }}>
              <Text style={{ color: INK, fontSize: 14, fontFamily: "REM_BOLD" }}>{titleOf(s)}</Text>
              <Text style={{ color: MUTED, fontSize: 12, fontFamily: "REM_REGULAR" }}>{servedBy(s)}</Text>
              <StarRating rating={s.rating ?? 0} size={20} />
            </Card>
          ))}
        </>
      )}

      {/* The pop-up where the resident picks the stars */}
      <Sheet visible={!!picked} onClose={closeRating} title={t("rating.sheetTitle")}>
        <Text style={{ color: INK, fontSize: 14, fontFamily: "REM_BOLD" }}>{picked ? titleOf(picked) : ""}</Text>
        <Text style={{ color: MUTED, fontSize: 12, fontFamily: "REM_REGULAR" }}>{servedBy(picked)}</Text>

        <StarRating rating={stars} onChange={setStars} size={40} />

        <TextInput
          value={comment}
          onChangeText={setComment}
          placeholder={t("rating.commentPh")}
          placeholderTextColor={PLACEHOLDER}
          multiline
          maxLength={300}
          textAlignVertical="top"
          style={{ backgroundColor: "#fff", borderRadius: 20, padding: 14, minHeight: 90, color: INK, fontSize: 14, fontFamily: "REM_REGULAR" }}
        />

        <View style={{ flexDirection: "row", gap: 10 }}>
          <ActionButton label={t("common.cancel")} tone="ghost" disabled={saving} onPress={closeRating} />
          <ActionButton
            label={saving ? t("rating.sending") : t("rating.send")}
            icon="send-outline"
            disabled={saving}
            onPress={sendRating}
          />
        </View>
      </Sheet>
    </Page>
  );
}