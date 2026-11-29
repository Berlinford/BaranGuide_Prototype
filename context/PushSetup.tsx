import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Notifications from "expo-notifications";
import { useRouter } from "expo-router";
import { useEffect, useRef } from "react";
import { Alert, Linking } from "react-native";
import { useAuth } from "../context/AuthContext";
import { registerForPush } from "../lib/push";

const ASKED_KEY = "push_denied_prompted";

export default function PushSetup() {
  const router = useRouter();
  const { role, userId, loading } = useAuth();
  const last = Notifications.useLastNotificationResponse();
  const handled = useRef<string | null>(null);

  // register this phone for notifications (quietly)
  useEffect(() => {
    if (loading || !role || !userId) return;

    registerForPush()
      .then(async (r) => {
        if (r !== "denied") return;

        // remind the user only once, not on every app start
        if (await AsyncStorage.getItem(ASKED_KEY)) return;
        await AsyncStorage.setItem(ASKED_KEY, "1");

        Alert.alert(
          "Turn on notifications",
          "Without notifications, you won't be told when your requests or reports are updated.",
          [
            { text: "Later", style: "cancel" },
            { text: "Open settings", onPress: () => Linking.openSettings() },
          ]
        );
      })
      .catch(() => {});
  }, [loading, role, userId]);

  // tapping a notification opens its screen
  useEffect(() => {
    if (!last || loading || !role) return;
    const id = last.notification.request.identifier;
    if (handled.current === id) return;
    handled.current = id;

    const route = last.notification.request.content.data?.route;
    if (typeof route === "string") setTimeout(() => router.navigate(route as any), 600);
  }, [last, loading, role]);

  return null;
}