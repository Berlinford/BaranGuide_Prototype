import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { useRouter } from "expo-router";
import { useTranslation } from "react-i18next";
import { Alert, Linking, Pressable, ScrollView, Text, View } from "react-native";
import LanguageSwitcher from "../../components/LanguageSwitcher";
import { useAuth } from "../../context/AuthContext";

const ORANGE = ["#FFD966", "#FF9A4D"] as const;
const INK = "#3B2300";
const MUTED = "#6B4A1E";

type IconName = keyof typeof Ionicons.glyphMap;

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View>
      <Text style={{ color: INK, fontSize: 14, fontFamily: "REM_BOLD", marginBottom: 8, marginLeft: 6 }}>{title}</Text>
      <View style={{ backgroundColor: "#fff", borderRadius: 24, paddingVertical: 4, paddingHorizontal: 14 }}>
        {children}
      </View>
    </View>
  );
}

function Row({
  icon,
  label,
  sub,
  onPress,
  last,
}: {
  icon: IconName;
  label: string;
  sub?: string;
  onPress: () => void;
  last?: boolean;
}) {
  return (
    <Pressable
      onPress={onPress}
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: 12,
        paddingVertical: 12,
        borderBottomWidth: last ? 0 : 1,
        borderBottomColor: "#F5E6BE",
      }}
    >
      <View
        style={{
          width: 36,
          height: 36,
          borderRadius: 18,
          backgroundColor: "#FFD966",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <Ionicons name={icon} size={18} color={INK} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={{ color: INK, fontSize: 14, fontFamily: "REM_BOLD" }}>{label}</Text>
        {sub ? <Text style={{ color: MUTED, fontSize: 11, marginTop: 1, fontFamily: "REM_REGULAR" }}>{sub}</Text> : null}
      </View>
      <Ionicons name="chevron-forward" size={18} color={MUTED} />
    </Pressable>
  );
}

export default function Settings() {
  const router = useRouter();
  const { role, signOut } = useAuth();
  const { t } = useTranslation();

  const openAppSettings = () =>
    Linking.openSettings().catch(() => Alert.alert(t("settings.cantOpen")));

  const logout = () =>
    Alert.alert(t("settings.logout"), t("settings.logoutConfirm"), [
      { text: t("settings.cancel"), style: "cancel" },
      { text: t("settings.logout"), style: "destructive", onPress: () => signOut() },
    ]);

  const goHome = () =>
    router.navigate((role === "official" ? "/official-home" : "/") as any);

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: "#FFF1C7" }}
      contentContainerStyle={{ paddingBottom: 130 }}
      showsVerticalScrollIndicator={false}
    >
      {/* Header */}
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
        <LinearGradient
          colors={ORANGE}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={{
            paddingTop: 48,
            paddingHorizontal: 16,
            paddingBottom: 20,
            borderBottomLeftRadius: 24,
            borderBottomRightRadius: 24,
            overflow: "hidden",
          }}
        >
          <View style={{ flexDirection: "row", alignItems: "center" }}>
            <Pressable onPress={goHome} hitSlop={12} style={{ marginRight: 12 }}>
              <Ionicons name="chevron-back" size={28} color={INK} />
            </Pressable>
            <Text style={{ color: INK, fontSize: 20, fontFamily: "REM_BOLD" }}>{t("tabs.settings")}</Text>
          </View>
        </LinearGradient>
      </View>

      <View style={{ paddingHorizontal: 20, paddingTop: 20, gap: 20 }}>
        {/* Language */}
        <Section title={t("settings.preferences")}>
          <LanguageSwitcher />
        </Section>

        {/* Privacy */}
        <Section title={t("settings.privacy")}>
          <Row
            icon="location-outline"
            label={t("settings.location")}
            sub={t("settings.locationSub")}
            onPress={openAppSettings}
          />
          <Row
            icon="camera-outline"
            label={t("settings.camera")}
            sub={t("settings.cameraSub")}
            onPress={openAppSettings}
            last
          />
        </Section>

        {/* Session */}
        <Section title={t("settings.account")}>
          <Row
            icon="notifications-outline"
            label="Notifications"
            onPress={() => router.navigate("/notifications" as any)}
          />
          <Row icon="time-outline" label="Activity history" onPress={() => router.navigate("/activity" as any)} />
          <Row icon="log-out-outline" label={t("settings.logout")} onPress={logout} last />
        </Section>

        <Text style={{ color: MUTED, fontSize: 11, textAlign: "center", fontFamily: "REM_REGULAR" }}>
          {t("settings.version", { v: "1.0.0" })}
        </Text>
      </View>
    </ScrollView>
  );
}