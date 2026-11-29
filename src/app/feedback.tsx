import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { useRouter } from "expo-router";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { ActivityIndicator, Alert, KeyboardAvoidingView, Platform, Pressable, Text, TextInput, View } from "react-native";
import { CREAM, INK, MUTED, ORANGE, Page, PLACEHOLDER } from "../../components/ui";
import { useAuth } from "../../context/AuthContext";
import { submit } from "../../lib/offline";

// These values are stored in the database (see supabase/migrations/20261129000000_feedback.sql).
const CATEGORIES = ["Suggestion", "Problem", "Compliment", "Other"] as const;
type Category = (typeof CATEGORIES)[number];

const MAX = 2000;

export default function Feedback() {
  const router = useRouter();
  const { t } = useTranslation();
  const { role } = useAuth();
  const official = role === "official";

  const [category, setCategory] = useState<Category>("Suggestion");
  const [rating, setRating] = useState(0); // 0 = not rated
  const [message, setMessage] = useState("");
  const [sending, setSending] = useState(false);

  const goBack = () => router.navigate("/profile" as any);

  const send = async () => {
    if (sending) return;
    if (!message.trim()) return Alert.alert(t("feedback.missingTitle"), t("feedback.missingBody"));

    setSending(true);
    const { queued, error } = await submit("feedback", {
      role,
      category,
      rating: rating || null,
      message: message.trim(),
    });
    setSending(false);

    if (error) return Alert.alert(t("feedback.failTitle"), error.message);

    setMessage("");
    setRating(0);
    setCategory("Suggestion");
    Alert.alert(
      queued ? t("feedback.queuedTitle") : t("feedback.sentTitle"),
      queued ? t("feedback.queuedBody") : t("feedback.sentBody"),
      [{ text: t("feedback.ok"), onPress: goBack }]
    );
  };

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: CREAM }}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <Page title={t("feedback.title")} variant={official ? "official" : "resident"} backTo="/profile">
        <Text style={{ color: MUTED, fontSize: 13, lineHeight: 19, fontFamily: "REM_REGULAR" }}>
          {t("feedback.intro")}
        </Text>

        {/* what kind of feedback */}
        <View style={{ gap: 8 }}>
          <Text style={{ color: INK, fontSize: 14, fontFamily: "REM_BOLD", marginLeft: 6 }}>{t("feedback.category")}</Text>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            {CATEGORIES.map((c) => {
              const active = category === c;
              return (
                <Pressable
                  key={c}
                  onPress={() => setCategory(c)}
                  style={{
                    paddingHorizontal: 16,
                    paddingVertical: 9,
                    borderRadius: 20,
                    backgroundColor: active ? INK : "#fff",
                  }}
                >
                  <Text style={{ color: active ? "#FFD966" : INK, fontSize: 13, fontFamily: "REM_BOLD" }}>
                    {t(`feedback.categories.${c}`)}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        {/* star rating, optional. Tapping the same star again clears it. */}
        <View style={{ gap: 8 }}>
          <Text style={{ color: INK, fontSize: 14, fontFamily: "REM_BOLD", marginLeft: 6 }}>{t("feedback.rating")}</Text>
          <View style={{ flexDirection: "row", gap: 6, backgroundColor: "#fff", borderRadius: 24, padding: 12, justifyContent: "center" }}>
            {[1, 2, 3, 4, 5].map((n) => (
              <Pressable
                key={n}
                onPress={() => setRating(rating === n ? 0 : n)}
                hitSlop={6}
                accessibilityRole="button"
                accessibilityLabel={t("feedback.stars", { n })}
              >
                <Ionicons name={n <= rating ? "star" : "star-outline"} size={36} color={n <= rating ? "#FF9A4D" : "#A88B5C"} />
              </Pressable>
            ))}
          </View>
        </View>

        {/* the message */}
        <View style={{ gap: 8 }}>
          <Text style={{ color: INK, fontSize: 14, fontFamily: "REM_BOLD", marginLeft: 6 }}>{t("feedback.message")}</Text>
          <TextInput
            value={message}
            onChangeText={setMessage}
            placeholder={t("feedback.placeholder")}
            placeholderTextColor={PLACEHOLDER}
            multiline
            maxLength={MAX}
            textAlignVertical="top"
            style={{
              backgroundColor: "#fff",
              borderRadius: 24,
              paddingHorizontal: 16,
              paddingTop: 14,
              paddingBottom: 14,
              minHeight: 150,
              color: INK,
              fontSize: 14,
              lineHeight: 20,
              fontFamily: "REM_REGULAR",
            }}
          />
          <Text style={{ color: MUTED, fontSize: 11, textAlign: "right", marginRight: 6, fontFamily: "REM_REGULAR" }}>
            {message.length}/{MAX}
          </Text>
        </View>

        <Pressable onPress={send} disabled={sending} style={{ borderRadius: 32, overflow: "hidden", opacity: sending ? 0.7 : 1 }}>
          <LinearGradient
            colors={ORANGE}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={{ paddingVertical: 15, alignItems: "center", flexDirection: "row", justifyContent: "center", gap: 8 }}
          >
            {sending ? (
              <ActivityIndicator color={INK} />
            ) : (
              <>
                <Ionicons name="send" size={18} color={INK} />
                <Text style={{ color: INK, fontSize: 15, fontFamily: "REM_BOLD" }}>{t("feedback.send")}</Text>
              </>
            )}
          </LinearGradient>
        </Pressable>
      </Page>
    </KeyboardAvoidingView>
  );
}