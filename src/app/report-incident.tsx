import { Ionicons } from "@expo/vector-icons";
import * as Crypto from "expo-crypto";
import * as ImageManipulator from "expo-image-manipulator";
import * as ImagePicker from "expo-image-picker";
import { LinearGradient } from "expo-linear-gradient";
import { useRouter } from "expo-router";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import {
  Alert,
  Image,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  Switch,
  Text,
  TextInput,
  View,
} from "react-native";
import { supabase } from "../../lib/supabase";
import { uploadPhoto } from "../../lib/upload";

const ORANGE = ["#FFD966", "#FF9A4D"] as const;
const INK = "#3B2300";
const MUTED = "#6B4A1E";
const PLACEHOLDER = "#A88B5C";
const MAX_PHOTOS = 3;

// the English labels are what gets saved in the database; the screen shows translations
const INCIDENT_TYPES = [
  { label: "Noise Complaint", icon: "volume-high-outline" },
  { label: "Theft / Robbery", icon: "lock-open-outline" },
  { label: "Fire", icon: "flame-outline" },
  { label: "Flooding", icon: "water-outline" },
  { label: "Fighting / Violence", icon: "alert-circle-outline" },
  { label: "Road / Accident", icon: "car-outline" },
  { label: "Broken Streetlight", icon: "bulb-outline" },
  { label: "Illegal Dumping", icon: "trash-outline" },
  { label: "Other", icon: "ellipsis-horizontal-circle-outline" },
] as const;

const URGENCY = [
  { label: "Low", bg: "#CDEFD3", text: "#14532D" },
  { label: "Medium", bg: "#FFF1C2", text: "#6B4A00" },
  { label: "Urgent", bg: "#FFC9B8", text: "#7A1F00" },
] as const;

function formatNow() {
  const d = new Date();
  const date = d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
  const time = d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
  return { date, time };
}

// resize + re-encode as a plain JPEG (also converts PNG / HEIC photos)
async function toJpeg(uri: string) {
  const out = await ImageManipulator.manipulateAsync(uri, [{ resize: { width: 1280 } }], {
    compress: 0.8,
    format: ImageManipulator.SaveFormat.JPEG,
  });
  return out.uri;
}

function Label({ children, required }: { children: string; required?: boolean }) {
  return (
    <Text style={{ color: INK, fontSize: 14, fontFamily: "REM_BOLD", marginBottom: 6, marginLeft: 6 }}>
      {children}
      {required ? <Text style={{ color: "#C2410C" }}> *</Text> : null}
    </Text>
  );
}

function Field({
  value,
  onChangeText,
  placeholder,
  multiline,
  keyboardType,
  icon,
}: {
  value: string;
  onChangeText: (t: string) => void;
  placeholder: string;
  multiline?: boolean;
  keyboardType?: "default" | "phone-pad";
  icon?: keyof typeof Ionicons.glyphMap;
}) {
  return (
    <View
      style={{
        backgroundColor: "#fff",
        borderRadius: multiline ? 24 : 32,
        paddingHorizontal: 16,
        paddingVertical: multiline ? 12 : 4,
        flexDirection: "row",
        alignItems: multiline ? "flex-start" : "center",
        gap: 10,
      }}
    >
      {icon ? <Ionicons name={icon} size={20} color={MUTED} style={{ marginTop: multiline ? 2 : 0 }} /> : null}
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={PLACEHOLDER}
        multiline={multiline}
        keyboardType={keyboardType}
        textAlignVertical={multiline ? "top" : "center"}
        style={{
          flex: 1,
          color: INK,
          fontSize: 14,
          fontFamily: "REM_REGULAR",
          minHeight: multiline ? 110 : 44,
        }}
      />
    </View>
  );
}

export default function IncidentReport() {
  const router = useRouter();
  const { t } = useTranslation();
  const now = formatNow();

  const [type, setType] = useState<string | null>(null);
  const [urgency, setUrgency] = useState<string>("Medium");
  const [details, setDetails] = useState("");
  const [date, setDate] = useState(now.date);
  const [time, setTime] = useState(now.time);
  const [address, setAddress] = useState("");
  const [landmark, setLandmark] = useState("");
  const [involved, setInvolved] = useState("");
  const [photos, setPhotos] = useState<string[]>([]);
  const [anonymous, setAnonymous] = useState(false);
  const [name, setName] = useState("");
  const [contact, setContact] = useState("");
  const [sending, setSending] = useState(false);

  const pickPhoto = async () => {
    if (photos.length >= MAX_PHOTOS) {
      Alert.alert(t("report.photoLimitTitle"), t("report.photoLimitBody", { max: MAX_PHOTOS }));
      return;
    }
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      Alert.alert(t("report.permTitle"), t("report.permPhoto"));
      return;
    }
    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      quality: 0.7,
    });
    if (!res.canceled) setPhotos((p) => [...p, res.assets[0].uri]);
  };

  const takePhoto = async () => {
    if (photos.length >= MAX_PHOTOS) {
      Alert.alert(t("report.photoLimitTitle"), t("report.photoLimitBody", { max: MAX_PHOTOS }));
      return;
    }
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) {
      Alert.alert(t("report.permTitle"), t("report.permCamera"));
      return;
    }
    const res = await ImagePicker.launchCameraAsync({ quality: 0.7 });
    if (!res.canceled) setPhotos((p) => [...p, res.assets[0].uri]);
  };

  const resetForm = () => {
    const fresh = formatNow();
    setType(null);
    setUrgency("Medium");
    setDetails("");
    setDate(fresh.date);
    setTime(fresh.time);
    setAddress("");
    setLandmark("");
    setInvolved("");
    setPhotos([]);
    setAnonymous(false);
    setName("");
    setContact("");
  };

  const submit = async () => {
    if (sending) return;
    if (!type) return Alert.alert(t("report.missingTitle"), t("report.chooseType"));
    if (details.trim().length < 10) return Alert.alert(t("report.missingTitle"), t("report.describe"));
    if (!address.trim()) return Alert.alert(t("report.missingTitle"), t("report.enterWhere"));
    if (!anonymous && (!name.trim() || !contact.trim()))
      return Alert.alert(t("report.missingTitle"), t("report.enterNameContact"));

    setSending(true);

    // 1. upload the photos
    const uploaded: string[] = [];
    try {
      for (const uri of photos) {
        const path = `${Crypto.randomUUID()}.jpg`;
        await uploadPhoto("incident-photos", path, await toJpeg(uri));
        uploaded.push(path);
      }
    } catch (e: any) {
      console.log("photo upload error:", e);
      if (uploaded.length) supabase.storage.from("incident-photos").remove(uploaded).catch(() => {});
      setSending(false);
      return Alert.alert(t("report.uploadFail"), e?.message ?? t("report.checkInternet"));
    }

    // 2. save the report
    const { error } = await supabase.from("incident_reports").insert({
      type,
      urgency,
      details: details.trim(),
      incident_date: date.trim(),
      incident_time: time.trim(),
      address: address.trim(),
      landmark: landmark.trim(),
      involved: involved.trim(),
      photo_paths: uploaded,
      reporter_name: anonymous ? null : name.trim(),
      contact: anonymous ? null : contact.trim(),
    });
    setSending(false);

    if (error) {
      // don't leave orphaned photos behind
      if (uploaded.length) supabase.storage.from("incident-photos").remove(uploaded).catch(() => {});
      return Alert.alert(t("report.sendFail"), error.message);
    }

    resetForm();

    Alert.alert(t("report.sentTitle"), t("report.sentBody"), [
      { text: t("report.ok"), onPress: () => router.navigate("/") },
    ]);
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <ScrollView
        style={{ flex: 1, backgroundColor: "#FFF1C7" }}
        contentContainerStyle={{ paddingBottom: 130 }}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        {/* Header (same style as Home / Requests) */}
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
              <Pressable onPress={() => router.navigate("/")} hitSlop={12} style={{ marginRight: 12 }}>
                <Ionicons name="chevron-back" size={28} color={INK} />
              </Pressable>
              <Text style={{ color: INK, fontSize: 20, fontFamily: "REM_BOLD" }}>{t("report.title")}</Text>
            </View>
          </LinearGradient>
        </View>

        <View style={{ paddingHorizontal: 20, paddingTop: 20, gap: 20 }}>
          {/* Emergency note */}
          <View
            style={{
              backgroundColor: "#FFD9A8",
              borderRadius: 24,
              padding: 14,
              flexDirection: "row",
              gap: 10,
              alignItems: "center",
            }}
          >
            <Ionicons name="warning-outline" size={22} color="#7A3E00" />
            <Text style={{ flex: 1, color: "#7A3E00", fontSize: 12, fontFamily: "REM_REGULAR" }}>
              {t("report.emergencyNote")}
            </Text>
          </View>

          {/* Incident type */}
          <View>
            <Label required>{t("report.incidentType")}</Label>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
              {INCIDENT_TYPES.map((it) => {
                const active = type === it.label;
                return (
                  <Pressable
                    key={it.label}
                    onPress={() => setType(it.label)}
                    style={{
                      flexDirection: "row",
                      alignItems: "center",
                      gap: 6,
                      paddingHorizontal: 12,
                      paddingVertical: 8,
                      borderRadius: 20,
                      backgroundColor: active ? "#FF9A4D" : "#fff",
                    }}
                  >
                    <Ionicons name={it.icon as any} size={16} color={INK} />
                    <Text style={{ color: INK, fontSize: 12, fontFamily: active ? "REM_BOLD" : "REM_REGULAR" }}>
                      {t(`incidentTypes.${it.label}`, { defaultValue: it.label })}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>

          {/* Urgency */}
          <View>
            <Label>{t("report.howUrgent")}</Label>
            <View style={{ flexDirection: "row", gap: 8 }}>
              {URGENCY.map((u) => {
                const active = urgency === u.label;
                return (
                  <Pressable
                    key={u.label}
                    onPress={() => setUrgency(u.label)}
                    style={{
                      flex: 1,
                      alignItems: "center",
                      paddingVertical: 10,
                      borderRadius: 20,
                      backgroundColor: active ? u.bg : "#fff",
                      borderWidth: 2,
                      borderColor: active ? u.text : "transparent",
                    }}
                  >
                    <Text style={{ color: active ? u.text : MUTED, fontSize: 13, fontFamily: "REM_BOLD" }}>
                      {t(`urgency.${u.label}`, { defaultValue: u.label })}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>

          {/* Details */}
          <View>
            <Label required>{t("report.whatHappened")}</Label>
            <Field
              value={details}
              onChangeText={setDetails}
              placeholder={t("report.whatHappenedPh")}
              multiline
            />
          </View>

          {/* Date & time */}
          <View>
            <Label required>{t("report.when")}</Label>
            <View style={{ flexDirection: "row", gap: 10 }}>
              <View style={{ flex: 1 }}>
                <Field value={date} onChangeText={setDate} placeholder={t("report.date")} icon="calendar-outline" />
              </View>
              <View style={{ flex: 1 }}>
                <Field value={time} onChangeText={setTime} placeholder={t("report.time")} icon="time-outline" />
              </View>
            </View>
          </View>

          {/* Location */}
          <View>
            <Label required>{t("report.location")}</Label>
            <View style={{ gap: 10 }}>
              <Field
                value={address}
                onChangeText={setAddress}
                placeholder={t("report.addressPh")}
                icon="location-outline"
              />
              <Field
                value={landmark}
                onChangeText={setLandmark}
                placeholder={t("report.landmarkPh")}
                icon="navigate-outline"
              />
            </View>
          </View>

          {/* People involved */}
          <View>
            <Label>{t("report.involved")}</Label>
            <Field
              value={involved}
              onChangeText={setInvolved}
              placeholder={t("report.involvedPh")}
              multiline
            />
          </View>

          {/* Photos */}
          <View>
            <Label>{t("report.photos", { n: photos.length, max: MAX_PHOTOS })}</Label>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
              {photos.map((uri, i) => (
                <View key={uri + i} style={{ width: 92, height: 92 }}>
                  <Image source={{ uri }} style={{ width: 92, height: 92, borderRadius: 24 }} />
                  <Pressable
                    onPress={() => setPhotos((p) => p.filter((_, idx) => idx !== i))}
                    hitSlop={8}
                    style={{
                      position: "absolute",
                      top: -6,
                      right: -6,
                      backgroundColor: INK,
                      borderRadius: 12,
                      width: 24,
                      height: 24,
                      alignItems: "center",
                      justifyContent: "center",
                    }}
                  >
                    <Ionicons name="close" size={16} color="#fff" />
                  </Pressable>
                </View>
              ))}

              {photos.length < MAX_PHOTOS && (
                <>
                  <Pressable
                    onPress={takePhoto}
                    style={{
                      width: 92,
                      height: 92,
                      borderRadius: 24,
                      backgroundColor: "#FFD966",
                      alignItems: "center",
                      justifyContent: "center",
                      gap: 4,
                    }}
                  >
                    <Ionicons name="camera-outline" size={26} color={INK} />
                    <Text style={{ color: INK, fontSize: 11, fontFamily: "REM_BOLD" }}>{t("report.camera")}</Text>
                  </Pressable>
                  <Pressable
                    onPress={pickPhoto}
                    style={{
                      width: 92,
                      height: 92,
                      borderRadius: 24,
                      backgroundColor: "#fff",
                      alignItems: "center",
                      justifyContent: "center",
                      gap: 4,
                    }}
                  >
                    <Ionicons name="image-outline" size={26} color={INK} />
                    <Text style={{ color: INK, fontSize: 11, fontFamily: "REM_BOLD" }}>{t("report.gallery")}</Text>
                  </Pressable>
                </>
              )}
            </View>
          </View>

          {/* Reporter info */}
          <View>
            <Label>{t("report.yourInfo")}</Label>
            <View style={{ gap: 10 }}>
              <View
                style={{
                  backgroundColor: "#fff",
                  borderRadius: 32,
                  paddingVertical: 10,
                  paddingLeft: 16,
                  paddingRight: 14,
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 12,
                }}
              >
                <View style={{ flex: 1 }}>
                  <Text style={{ color: INK, fontSize: 14, fontFamily: "REM_BOLD" }}>{t("report.anonymous")}</Text>
                  <Text style={{ color: MUTED, fontSize: 11, marginTop: 2, fontFamily: "REM_REGULAR" }}>
                    {t("report.anonymousSub")}
                  </Text>
                </View>
                <Switch
                  value={anonymous}
                  onValueChange={setAnonymous}
                  trackColor={{ false: "#E5D3A8", true: "#FF9A4D" }}
                  thumbColor="#fff"
                />
              </View>

              {!anonymous && (
                <>
                  <Field value={name} onChangeText={setName} placeholder={t("report.fullName")} icon="person-outline" />
                  <Field
                    value={contact}
                    onChangeText={setContact}
                    placeholder={t("report.contact")}
                    keyboardType="phone-pad"
                    icon="call-outline"
                  />
                </>
              )}
            </View>
          </View>

          {/* Submit */}
          <Pressable
            onPress={submit}
            disabled={sending}
            style={{ borderRadius: 32, overflow: "hidden", marginTop: 4, opacity: sending ? 0.6 : 1 }}
          >
            <LinearGradient
              colors={ORANGE}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={{
                paddingVertical: 16,
                alignItems: "center",
                flexDirection: "row",
                justifyContent: "center",
                gap: 8,
              }}
            >
              <Ionicons name="send-outline" size={18} color={INK} />
              <Text style={{ color: INK, fontSize: 16, fontFamily: "REM_BOLD" }}>
                {sending ? t("report.sending") : t("report.submit")}
              </Text>
            </LinearGradient>
          </Pressable>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}