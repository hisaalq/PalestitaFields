// app/(tabs)/satellite.tsx
import { useCallback, useEffect, useRef, useState } from "react";
import { SafeAreaView, View, Text, StyleSheet, Pressable, ActivityIndicator, ScrollView, Linking } from "react-native";
import { useFocusEffect } from "@react-navigation/native";
import { COLORS } from "../../src/theme/colors";

// Fetch a single random Earth Observatory event from NASA's EONET API (no API key required)
// Docs: https://eonet.gsfc.nasa.gov/docs/v3
const EONET_URL =
  "https://eonet.gsfc.nasa.gov/api/v3/events?status=open&days=30&limit=100"; // tune days/limit as you like

// --- Types (subset of EONET) ---
type EonetCategory = { id: number; title: string };
type EonetSource = { id: string; url: string; title?: string };
type EonetGeometry = {
  date: string; // ISO
  type: "Point" | "Polygon";
  coordinates: number[] | number[][][];
};
export type EonetEvent = {
  id: string;
  title: string;
  description?: string;
  link?: string; // API link for event
  categories?: EonetCategory[];
  sources?: EonetSource[];
  geometry?: EonetGeometry[];
  closed?: string | null;
};

function pickOne<T>(arr: T[]): T | null {
  if (!arr || arr.length === 0) return null;
  return arr[Math.floor(Math.random() * arr.length)] ?? null;
}

export default function SatelliteScreen() {
  const [event, setEvent] = useState<EonetEvent | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const load = useCallback(async () => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setLoading(true);
    setError(null);

    try {
      const res = await fetch(EONET_URL, { signal: controller.signal, headers: { Accept: "application/json" } });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      const items: EonetEvent[] = Array.isArray(data?.events)
        ? data.events
        : Array.isArray(data)
        ? data
        : Array.isArray(data?.results)
        ? data.results
        : [];
      const one = pickOne(items);
      if (!one) throw new Error("No events available");
      setEvent(one);
    } catch (e: any) {
      if (e?.name === "AbortError") return;
      setError(e?.message ?? "Failed to load NASA event");
      setEvent(null);
    } finally {
      setLoading(false);
    }
  }, []);

  // Load on focus so opening the tab gives a fresh random event
  useFocusEffect(
    useCallback(() => {
      load();
      return () => abortRef.current?.abort();
    }, [load])
  );

  // Also do an initial load on mount
  useEffect(() => { load(); return () => abortRef.current?.abort(); }, [load]);

  const title = event?.title ?? "Earth Observatory Event";
  const category = event?.categories?.[0]?.title;
  const when = event?.geometry?.[event.geometry.length - 1]?.date;
  const readableDate = when ? new Date(when).toUTCString() : undefined;
  const sourceUrl = event?.sources?.[0]?.url || event?.link;

  return (
    <SafeAreaView style={styles.root}>
      <View style={styles.headerRow}>
        <Text style={styles.title}>Satellite</Text>
        <View style={{ flex: 1 }} />
        <Pressable onPress={load} style={({ pressed }) => [styles.reloadBtn, { opacity: pressed ? 0.8 : 1 }]}>
          <Text style={styles.reloadText}>New Random</Text>
        </Pressable>
      </View>

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator />
          <Text style={styles.hint}>Fetching a random NASA Earth Observatory event…</Text>
        </View>
      ) : error ? (
        <View style={styles.errorBox}>
          <Text style={styles.errorText}>Error: {error}</Text>
          <Pressable onPress={load} style={({ pressed }) => [styles.retryBtn, { opacity: pressed ? 0.8 : 1 }]}>
            <Text style={styles.retryText}>Try again</Text>
          </Pressable>
          <Text style={styles.hint}>Endpoint: <Text style={{ fontWeight: "800" }}>{EONET_URL}</Text></Text>
        </View>
      ) : (
        <ScrollView contentContainerStyle={styles.scrollBody}>
          <View style={styles.card}>
            <Text style={styles.cardTitle}>{title}</Text>
            {category ? <Text style={styles.cardMeta}>Category: {category}</Text> : null}
            {readableDate ? <Text style={styles.cardMeta}>Latest observation: {readableDate}</Text> : null}
            {sourceUrl ? (
              <Pressable onPress={() => Linking.openURL(sourceUrl!)} style={({ pressed }) => [{ marginTop: 10 }, pressed && { opacity: 0.8 }]}>
                <Text style={styles.link}>Open event →</Text>
              </Pressable>
            ) : null}
          </View>
        </ScrollView>
      )}

      <View style={styles.footer}>
        <Text style={styles.meta}>Source: NASA EONET</Text>
        <Text style={styles.metaSm}>{EONET_URL}</Text>
      </View>
    </SafeAreaView>
  );
}

/* ----------------- Styles ----------------- */
const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: COLORS.bg },
  headerRow: { flexDirection: "row", alignItems: "center", paddingHorizontal: 16, paddingVertical: 12 },
  title: { fontSize: 22, fontWeight: "800", color: COLORS.primary },

  reloadBtn: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 10, borderWidth: 2, borderColor: COLORS.ctaBorder, backgroundColor: COLORS.white },
  reloadText: { color: COLORS.textDark, fontWeight: "800" },

  center: { alignItems: "center", justifyContent: "center", padding: 24 },

  errorBox: { marginHorizontal: 16, marginBottom: 8, padding: 12, borderRadius: 12, backgroundColor: COLORS.primary, borderWidth: 1, borderColor: "#F6CACA" },
  errorText: { color: COLORS.primary, fontWeight: "700", marginBottom: 8 },
  retryBtn: { alignSelf: "flex-start", backgroundColor: COLORS.cta, borderColor: COLORS.ctaBorder, borderWidth: 2, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 10 },
  retryText: { color: COLORS.textDark, fontWeight: "800" },
  hint: { marginTop: 6, color: COLORS.muted },

  scrollBody: { padding: 16 },
  card: { backgroundColor: COLORS.white, borderRadius: 14, padding: 14, borderWidth: 1, borderColor: "#E7DFDB" },
    cardTitle: { fontSize: 16, fontWeight: "800", color: "#ffffff", marginBottom: 6 },
  cardBody: { color: "#ffffff" },
  cardMeta: { marginTop: 4, color: "#ffffff" },
  link: { color: "#ffffff", fontWeight: "800" },

  footer: { padding: 12, borderTopWidth: 1, borderTopColor: "#EFE7E2" },
  meta: { color: COLORS.muted, fontSize: 12 },
  metaSm: { color: COLORS.muted, fontSize: 10 },
});
