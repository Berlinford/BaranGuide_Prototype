import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { useRouter } from "expo-router";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import {
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from "react-native";
import { supabase } from "../../lib/supabase";

const ORANGE = ["#FFD966", "#FF9A4D"] as const;
const FIELD_BG = "#ffffff";
const INK = "#3B2300";

// these exact English values are what gets saved in the database
const DOCUMENT_TYPES = [
  "Barangay Clearance",
  "Certificate of Residency",
  "Certificate of Indigency",
  "Barangay ID",
  "Business Clearance",
];

function Field({ label, style, inputStyle, ...props }: any) {
  return (
    <View style={style}>
      <Text style={{ color: INK, fontSize: 13, marginBottom: 4, marginLeft: 12, fontFamily: "REM_BOLD" }}>
        {label}
      </Text>
      <TextInput
        placeholderTextColor="#8A6A3A"
        style={[
          {
            backgroundColor: FIELD_BG,
            borderRadius: 24,
            paddingHorizontal: 16,
            height: 48,
            color: INK,
            fontFamily: "REM_REGULAR",
          },
          inputStyle,
        ]}
        {...props}
      />
    </View>
  );
}

export default function DocumentRequest() {
  const router = useRouter();
  const { t } = useTranslation();

  const [sending, setSending] = useState(false);
  const [fullName, setFullName] = useState("");
  const [contact, setContact] = useState("");
  const [address, setAddress] = useState("");
  const [docType, setDocType] = useState("");
  const [copies, setCopies] = useState("1");
  const [purpose, setPurpose] = useState("");
  const [pickerOpen, setPickerOpen] = useState(false);

  const docLabel = (v: string) => t(`docTypes.${v}`, { defaultValue: v });

  const goBack = () => {
    if (router.canGoBack()) router.back();
    else router.navigate("/");
  };

  const submit = async () => {
    if (!fullName.trim() || !contact.trim() || !address.trim() || !docType || !purpose.trim()) {
      Alert.alert(t("docRequest.missingTitle"), t("docRequest.missingBody"));
      return;
    }
    if (!copies || Number(copies) < 1) {
      Alert.alert(t("docRequest.copiesTitle"), t("docRequest.copiesBody"));
      return;
    }

    setSending(true);

    const { error } = await supabase.from("document_requests").insert({
      full_name: fullName.trim(),
      contact: contact.trim(),
      address: address.trim(),
      doc_type: docType,
      copies: Number(copies),
      purpose: purpose.trim(),
    });

    setSending(false);

    if (error) {
      Alert.alert(t("docRequest.submitFail"), error.message);
      return;
    }

    Alert.alert(t("docRequest.submittedTitle"), t("docRequest.submittedBody", { doc: docLabel(docType) }), [
      { text: t("docRequest.ok"), onPress: () => router.navigate("/") },
    ]);
  };

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: "#FFF1C7" }}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <ScrollView
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: 130 }}
      >
        {/* Header (same style as the Home screen) */}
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
          {/* Extension that fills the bounce gap above the header */}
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
              <Pressable onPress={goBack} hitSlop={12} style={{ marginRight: 12 }}>
                <Ionicons name="chevron-back" size={28} color={INK} />
              </Pressable>
              <Text style={{ color: INK, fontSize: 20, fontFamily: "REM_BOLD" }}>
                {t("docRequest.title")}
              </Text>
            </View>
          </LinearGradient>
        </View>

        {/* Padded form content */}
        <View style={{ paddingHorizontal: 20, paddingTop: 20 }}>
          {/* Full Name + Contact Number */}
          <View style={{ flexDirection: "row", gap: 12, marginBottom: 16 }}>
            <Field
              label={t("docRequest.fullName")}
              placeholder={t("docRequest.fullNamePh")}
              style={{ flex: 1 }}
              value={fullName}
              onChangeText={setFullName}
              autoCapitalize="words"
            />
            <Field
              label={t("docRequest.contact")}
              placeholder={t("docRequest.contactPh")}
              style={{ flex: 1 }}
              value={contact}
              onChangeText={setContact}
              keyboardType="phone-pad"
            />
          </View>

          {/* Document Type + Copies */}
          <View style={{ flexDirection: "row", gap: 12, marginBottom: 16 }}>
            <View style={{ flex: 1 }}>
              <Text style={{ color: INK, fontSize: 13, marginBottom: 4, marginLeft: 12, fontFamily: "REM_BOLD" }}>
                {t("docRequest.docType")}
              </Text>
              <Pressable
                onPress={() => setPickerOpen(true)}
                style={{
                  backgroundColor: FIELD_BG,
                  borderRadius: 24,
                  paddingHorizontal: 16,
                  height: 48,
                  flexDirection: "row",
                  alignItems: "center",
                  justifyContent: "space-between",
                }}
              >
                <Text
                  numberOfLines={1}
                  style={{ color: docType ? INK : "#8A6A3A", flex: 1, fontFamily: "REM_REGULAR" }}
                >
                  {docType ? docLabel(docType) : t("docRequest.select")}
                </Text>
                <Ionicons name="chevron-down" size={18} color={INK} />
              </Pressable>
            </View>

            <Field
              label={t("docRequest.copies")}
              style={{ width: 90 }}
              value={copies}
              onChangeText={(v: string) => setCopies(v.replace(/[^0-9]/g, ""))}
              keyboardType="number-pad"
              maxLength={2}
              inputStyle={{ textAlign: "center" }}
            />
          </View>

          {/* Address */}
          <Field
            label={t("docRequest.address")}
            placeholder={t("docRequest.addressPh")}
            style={{ marginBottom: 16 }}
            value={address}
            onChangeText={setAddress}
          />

          {/* Purpose */}
          <Field
            label={t("docRequest.purpose")}
            placeholder={t("docRequest.purposePh")}
            style={{ marginBottom: 20 }}
            value={purpose}
            onChangeText={setPurpose}
            multiline
            textAlignVertical="top"
            inputStyle={{ height: 130, paddingTop: 14, borderRadius: 28 }}
          />

          {/* Submit */}
          <View style={{ alignItems: "flex-end" }}>
            <Pressable
              onPress={submit}
              disabled={sending}
              style={({ pressed }) => ({ opacity: pressed || sending ? 0.6 : 1, width: 140 })}
            >
              <LinearGradient
                colors={ORANGE}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={{ height: 56, width: 120, borderRadius: 24, alignItems: "center", justifyContent: "center" }}
              >
                <Text style={{ color: INK, fontSize: 14, fontFamily: "REM_BOLD" }}>{t("docRequest.submit")}</Text>
              </LinearGradient>
            </Pressable>
          </View>
        </View>
      </ScrollView>

      {/* Document type picker */}
      <Modal
        visible={pickerOpen}
        transparent
        animationType="fade"
        statusBarTranslucent
        onRequestClose={() => setPickerOpen(false)}
      >
        <View
          style={{
            flex: 1,
            backgroundColor: "rgba(59,35,0,0.45)",
            justifyContent: "center",
            paddingHorizontal: 24,
          }}
        >
          <Pressable
            style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }}
            onPress={() => setPickerOpen(false)}
          />
          <View style={{ backgroundColor: "#FFF1C7", borderRadius: 24, padding: 12 }}>
            <Text style={{ color: INK, fontSize: 16, fontFamily: "REM_BOLD", padding: 12 }}>
              {t("docRequest.selectType")}
            </Text>
            {DOCUMENT_TYPES.map((type) => (
              <Pressable
                key={type}
                onPress={() => {
                  setDocType(type);
                  setPickerOpen(false);
                }}
                style={{
                  padding: 14,
                  borderRadius: 16,
                  backgroundColor: docType === type ? FIELD_BG : "transparent",
                }}
              >
                <Text style={{ color: INK, fontFamily: "REM_REGULAR" }}>{docLabel(type)}</Text>
              </Pressable>
            ))}
          </View>
        </View>
      </Modal>
    </KeyboardAvoidingView>
  );
}