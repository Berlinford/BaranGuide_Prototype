import { useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { Alert, Text, TextInput, View } from "react-native";
import StarRating from "../../components/StarRating";
import { ActionButton, Card, EmptyState, INK, MUTED, Page, PLACEHOLDER, Sheet } from "../../components/ui";
import { useAuth } from "../../context/AuthContext";
import { useCached } from "../../lib/offline";
import { supabase } from "../../lib/supabase";

// one finished service the resident can rate
type Service = {
  kind: "request" | "sos";
  id: string;
  title: string;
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
    list.push({
      kind: "request",
      id: r.id,
      title: `${r.doc_type} (${r.ref})`,
      official: r.handled_by_name,
      rating: null,
    });
  }

  // 2. SOS alerts that are Resolved
  const sos = await supabase
    .from("sos_alerts")
    .select("id, ref, type, responder")
    .eq("user_id", userId)
    .eq("status", "Resolved");
  if (sos.error) throw sos.error;

  for (const s of sos.data ?? []) {
    list.push({
      kind: "sos",
      id: s.id,
      title: `${s.type} SOS (${s.ref})`,
      official: s.responder,
      rating: null,
    });
  }

  // 3. ratings this resident already gave
  const given = await supabase.from("feedback").select("kind, item_id, rating").eq("user_id", userId);
  if (given.error) throw given.error;

  for (const service of list) {
    const match = (given.data ?? []).find((f) => f.kind === service.kind && f.item_id === service.id);
    if (match) service.rating = match.rating;
  }

  return list;
}

export default function Feedback() {
  const { userId } = useAuth();

  const [picked, setPicked] = useState<Service | null>(null); // the service being rated
  const [stars, setStars] = useState(0);
  const [comment, setComment] = useState("");
  const [saving, setSaving] = useState(false);

  const { data, loading, offline, refresh } = useCached<Service[]>(
    userId ? `feedback:${userId}` : null,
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
      Alert.alert("Pick a rating", "Tap a star from 1 to 5.");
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
      Alert.alert("Couldn't send", error.code ? error.message : "You need internet to rate a service.");
      return;
    }

    closeRating();
    refresh();
    Alert.alert("Thank you!", "Your rating was sent to the barangay.");
  }

  return (
    <Page title="Rate our service">
      {offline && (
        <Text style={{ color: "#7A3E00", backgroundColor: "#FFD9A8", borderRadius: 16, padding: 8, textAlign: "center", fontSize: 11, fontFamily: "REM_BOLD" }}>
          Couldn't reach the server. Showing saved data. Rating needs internet.
        </Text>
      )}

      {loading ? (
        <Text style={{ color: INK, textAlign: "center", fontFamily: "REM_REGULAR" }}>Loading...</Text>
      ) : services.length === 0 ? (
        <EmptyState
          icon="star-outline"
          title="Nothing to rate yet"
          sub="Finished requests and SOS alerts will show up here."
        />
      ) : (
        <>
          <Text style={{ color: INK, fontSize: 16, fontFamily: "REM_BOLD" }}>Waiting for your rating ({waiting.length})</Text>

          {waiting.length === 0 && (
            <Text style={{ color: MUTED, fontSize: 12, fontFamily: "REM_REGULAR" }}>You're all caught up. Thank you!</Text>
          )}

          {waiting.map((s) => (
            <Card key={s.kind + s.id} style={{ gap: 6 }}>
              <Text style={{ color: INK, fontSize: 15, fontFamily: "REM_BOLD" }}>{s.title}</Text>
              <Text style={{ color: MUTED, fontSize: 12, fontFamily: "REM_REGULAR" }}>
                Served by: {s.official ?? "Barangay staff"}
              </Text>
              <ActionButton label="Rate this service" icon="star-outline" onPress={() => openRating(s)} />
            </Card>
          ))}

          {done.length > 0 && (
            <Text style={{ color: INK, fontSize: 16, fontFamily: "REM_BOLD", marginTop: 8 }}>Already rated ({done.length})</Text>
          )}

          {done.map((s) => (
            <Card key={s.kind + s.id} style={{ gap: 6 }}>
              <Text style={{ color: INK, fontSize: 14, fontFamily: "REM_BOLD" }}>{s.title}</Text>
              <Text style={{ color: MUTED, fontSize: 12, fontFamily: "REM_REGULAR" }}>
                Served by: {s.official ?? "Barangay staff"}
              </Text>
              <StarRating rating={s.rating ?? 0} size={20} />
            </Card>
          ))}
        </>
      )}

      {/* The pop-up where the resident picks the stars */}
      <Sheet visible={!!picked} onClose={closeRating} title="Rate this service">
        <Text style={{ color: INK, fontSize: 14, fontFamily: "REM_BOLD" }}>{picked?.title}</Text>
        <Text style={{ color: MUTED, fontSize: 12, fontFamily: "REM_REGULAR" }}>
          Served by: {picked?.official ?? "Barangay staff"}
        </Text>

        <StarRating rating={stars} onChange={setStars} size={40} />

        <TextInput
          value={comment}
          onChangeText={setComment}
          placeholder="Comment (optional)"
          placeholderTextColor={PLACEHOLDER}
          multiline
          maxLength={300}
          textAlignVertical="top"
          style={{ backgroundColor: "#fff", borderRadius: 20, padding: 14, minHeight: 90, color: INK, fontSize: 14, fontFamily: "REM_REGULAR" }}
        />

        <View style={{ flexDirection: "row", gap: 10 }}>
          <ActionButton label="Cancel" tone="ghost" disabled={saving} onPress={closeRating} />
          <ActionButton label={saving ? "Sending..." : "Send"} icon="send-outline" disabled={saving} onPress={sendRating} />
        </View>
      </Sheet>
    </Page>
  );
}