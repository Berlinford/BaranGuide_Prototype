import { Ionicons } from "@expo/vector-icons";
import { useMemo, useState } from "react";
import { Pressable, Text, View } from "react-native";
import { dayKey, sameDay } from "../lib/activityFilter";
import { GOLD, INK, MUTED, Sheet } from "./ui";

/**
 * A small month calendar in a bottom sheet. Made by hand so no extra package is needed.
 * Days with activity get a dot, and days in the future can't be picked.
 */
export default function DatePickerSheet({
  visible,
  onClose,
  title,
  value,
  onPick,
  marked,
  locale,
}: {
  visible: boolean;
  onClose: () => void;
  title: string;
  value: Date | null;
  onPick: (d: Date) => void;
  /** Set of dayKey() strings that have activity */
  marked?: Set<string>;
  locale: string;
}) {
  const today = new Date();
  const [view, setView] = useState({ y: today.getFullYear(), m: today.getMonth() });

  // Every time the sheet opens, start on the chosen date's month (or this month).
  // Done during render (React's recommended way) instead of in an effect.
  const [wasVisible, setWasVisible] = useState(visible);
  if (visible !== wasVisible) {
    setWasVisible(visible);
    if (visible) {
      const base = value ?? new Date();
      setView({ y: base.getFullYear(), m: base.getMonth() });
    }
  }

  const atCurrentMonth = view.y === today.getFullYear() && view.m === today.getMonth();

  const shift = (delta: number) =>
    setView((v) => {
      const d = new Date(v.y, v.m + delta, 1);
      return { y: d.getFullYear(), m: d.getMonth() };
    });

  const monthLabel = new Date(view.y, view.m, 1).toLocaleDateString(locale, { month: "long", year: "numeric" });

  // Jan 7 2024 was a Sunday
  const weekdays = useMemo(
    () =>
      Array.from({ length: 7 }, (_, i) => new Date(2024, 0, 7 + i).toLocaleDateString(locale, { weekday: "short" })),
    [locale]
  );

  const firstWeekday = new Date(view.y, view.m, 1).getDay();
  const daysInMonth = new Date(view.y, view.m + 1, 0).getDate();
  const cells: (number | null)[] = [
    ...Array.from({ length: firstWeekday }, () => null),
    ...Array.from({ length: daysInMonth }, (_, i) => i + 1),
  ];
  while (cells.length % 7 !== 0) cells.push(null);

  const endOfToday = new Date(today.getFullYear(), today.getMonth(), today.getDate(), 23, 59, 59, 999);

  return (
    <Sheet visible={visible} onClose={onClose} title={title}>
      {/* month switcher */}
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
        <Pressable onPress={() => shift(-1)} hitSlop={12} style={{ padding: 4 }}>
          <Ionicons name="chevron-back" size={24} color={INK} />
        </Pressable>
        <Text style={{ color: INK, fontSize: 16, fontFamily: "REM_BOLD" }}>{monthLabel}</Text>
        <Pressable
          onPress={() => shift(1)}
          disabled={atCurrentMonth}
          hitSlop={12}
          style={{ padding: 4, opacity: atCurrentMonth ? 0.25 : 1 }}
        >
          <Ionicons name="chevron-forward" size={24} color={INK} />
        </Pressable>
      </View>

      {/* weekday names */}
      <View style={{ flexDirection: "row" }}>
        {weekdays.map((w, i) => (
          <Text
            key={i}
            style={{ width: `${100 / 7}%`, textAlign: "center", color: MUTED, fontSize: 11, fontFamily: "REM_BOLD" }}
          >
            {w}
          </Text>
        ))}
      </View>

      {/* days */}
      <View style={{ flexDirection: "row", flexWrap: "wrap" }}>
        {cells.map((day, i) => {
          if (day === null) return <View key={`b${i}`} style={{ width: `${100 / 7}%`, height: 46 }} />;

          const date = new Date(view.y, view.m, day);
          const future = date.getTime() > endOfToday.getTime();
          const selected = !!value && sameDay(date, value);
          const isToday = sameDay(date, today);
          const hasActivity = !!marked?.has(dayKey(date));

          return (
            <View key={day} style={{ width: `${100 / 7}%`, height: 46, alignItems: "center", justifyContent: "center" }}>
              <Pressable
                disabled={future}
                onPress={() => onPick(date)}
                style={{
                  width: 38,
                  height: 38,
                  borderRadius: 19,
                  alignItems: "center",
                  justifyContent: "center",
                  backgroundColor: selected ? INK : "transparent",
                  borderWidth: isToday && !selected ? 2 : 0,
                  borderColor: "#FF9A4D",
                  opacity: future ? 0.3 : 1,
                }}
              >
                <Text style={{ color: selected ? GOLD : INK, fontSize: 14, fontFamily: selected || isToday ? "REM_BOLD" : "REM_REGULAR" }}>
                  {day}
                </Text>
                {hasActivity ? (
                  <View
                    style={{
                      position: "absolute",
                      bottom: 3,
                      width: 5,
                      height: 5,
                      borderRadius: 3,
                      backgroundColor: selected ? GOLD : "#FF9A4D",
                    }}
                  />
                ) : null}
              </Pressable>
            </View>
          );
        })}
      </View>
    </Sheet>
  );
}