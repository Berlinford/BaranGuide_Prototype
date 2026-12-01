import { Ionicons } from "@expo/vector-icons";
import { Pressable, View } from "react-native";

type Props = {
  rating: number;                  // how many stars are filled (0 to 5)
  onChange?: (n: number) => void;  // if given, the stars can be tapped
  size?: number;
};

export default function StarRating({ rating, onChange, size = 24 }: Props) {
  const stars = [1, 2, 3, 4, 5];

  return (
    <View style={{ flexDirection: "row", gap: 4 }}>
      {stars.map((n) => (
        <Pressable key={n} disabled={!onChange} onPress={() => onChange?.(n)} hitSlop={6}>
          {/* filled star up to the rating, outline star after it */}
          <Ionicons name={n <= rating ? "star" : "star-outline"} size={size} color="#F5A623" />
        </Pressable>
      ))}
    </View>
  );
}