// app/(tabs)/game.tsx
import { params, toSoil, toWater } from "../../src/game/gameParams";
import { useEffect, useMemo, useRef, useState } from "react";
import { SafeAreaView, View, Text, Pressable, StyleSheet, ImageBackground } from "react-native";
import { COLORS } from "../../src/theme/colors";

const BG_IMAGE = require("../../assets/images/main_Screen.png");

const STAGES = [
  { name: "Seed", icon: "🌱", xpRequired: 0 },
  { name: "Sprout", icon: "🌿", xpRequired: 30 },
  { name: "Young", icon: "🪴", xpRequired: 70 },
  { name: "Mature", icon: "🥕", xpRequired: 120 },
];

type Status = "idle" | "running" | "win" | "lose";
const clamp = (n: number, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, n));

// === NDVI / Soil params from your spec ===
const NDVI_START = 0.75;
const OPT_SOIL = 0.30;        // m³/m³
const K_DAMAGE = 0.5;         // per unit soil deviation (e.g., 0.1 -> 0.05 NDVI)
const K_HEAL = 0.1;           // per action unit
const OVERWATER_SOIL = 0.35;  // above this, NDVI penalized

// === Game-side scaling ===
// We keep a 0..100 "water level" for convenience; convert -> soil (0..0.5)
const WATER_TO_SOIL = (wLvl: number) => 0.5 * (wLvl / 100); // 100 -> 0.5
const SOIL_TO_WATER = (soil: number) => (soil / 0.5) * 100;

// Each Water click adds ~0.03 soil units (midpoint 0.01..0.05)
const WATER_CLICK_SOIL = 0.03;
const WATER_CLICK_WLVL = SOIL_TO_WATER(WATER_CLICK_SOIL); // ~6

// Each Fert click adds ~0.02 "fertility units" (we track 0..1)
const FERT_CLICK_UNITS = 0.02;
const FERT_LEACH_PER_TICK = 0.01; // slow decay

// Over-fertilize thresholds (soft/hard) in fertility units (0..1)
const FERT_SOFT = 0.30;
const FERT_HARD = 0.50;
const FERT_SAFE = 0.25;

// Over-water “safe snap” in water level so soil < 0.35
const WATER_SAFE_LVL = SOIL_TO_WATER(0.33); // ~66

// Stocks (limited resources)
const WATER_START_STOCK = 8;
const FERT_START_STOCK = 6;

export default function GameScreen() {
  // Visible progression
  const [xp, setXp] = useState(0);
  const [energy, setEnergy] = useState(0);

  // Hidden plant model
  const [ndvi, setNdvi] = useState(NDVI_START); // 0..1
  const [waterLvl, setWaterLvl] = useState(60); // 0..100 -> soil via WATER_TO_SOIL
  const [fertLvl, setFertLvl] = useState(0.20); // 0..1 hidden fertility index

  // Resources
  const [waterStock, setWaterStock] = useState(WATER_START_STOCK);
  const [fertStock, setFertStock] = useState(FERT_START_STOCK);

  // Overage flags for ongoing damage
  const [overWater, setOverWater] = useState(false);
  const [overFert, setOverFert] = useState(false);

  // Run state
  const [status, setStatus] = useState<Status>("idle");
  const [timeLeft, setTimeLeft] = useState(0);

  // timers
  const tickRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const countdownRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // Stage
  const stageIndex = useMemo(() => {
    const req = STAGES.map(s => s.xpRequired);
    return req.reduce((idx, reqXp, i) => (xp >= reqXp ? i : idx), 0);
  }, [xp]);
  const stage = STAGES[stageIndex];
  const nextStage = STAGES[stageIndex + 1];
  const nextStageXp = nextStage?.xpRequired ?? STAGES.at(-1)!.xpRequired;
  const stageProgress = nextStage ? Math.min(1, (xp - stage.xpRequired) / (nextStageXp - stage.xpRequired)) : 1;

  // Derived health (what we render)
  const health = Math.round(clamp(ndvi, 0, 1) * 100);

  // Start run (random 1–3 min), reset stocks and internals
  const startRun = () => {
    const duration = 60 + Math.floor(Math.random() * 121);
    setStatus("running");
    setTimeLeft(duration);
    setXp(0);
    setEnergy(0);
    setNdvi(NDVI_START);
    setWaterLvl(60);
    setFertLvl(0.20);
    setWaterStock(WATER_START_STOCK);
    setFertStock(FERT_START_STOCK);
    setOverWater(false);
    setOverFert(false);
  };

  /** Normalize any active overage (when clicking a *different* action). */
  const normalizeOverages = (except?: "water" | "fert") => {
    if (except !== "water" && overWater) {
      setWaterLvl((w) => Math.min(w, WATER_SAFE_LVL));
      setOverWater(false);
    }
    if (except !== "fert" && overFert) {
      setFertLvl((f) => Math.min(f, FERT_SAFE));
      setOverFert(false);
    }
  };

  // Main plant tick (every 5s): soil drift, fert leach, NDVI damage, ongoing penalties
  useEffect(() => {
    if (status !== "running") {
      if (tickRef.current) clearInterval(tickRef.current);
      return;
    }
    tickRef.current = setInterval(() => {
      // Soil moisture dries; fertility leaches
      setWaterLvl((w) => Math.max(0, w - 5));
      setFertLvl((f) => Math.max(0, f - FERT_LEACH_PER_TICK));

      // Damage from soil deviation (spec)
      const soil = WATER_TO_SOIL(waterLvl);
      let nextNdvi = ndvi - K_DAMAGE * Math.abs(OPT_SOIL - soil);

      // Extra penalty if still over-watered or over-fertilized
      if (overWater) {
        const overAmt = Math.max(0, WATER_TO_SOIL(waterLvl) - OVERWATER_SOIL);
        nextNdvi -= overAmt * 0.3; // mild continuous penalty
      }
      if (overFert) {
        nextNdvi -= (fertLvl > FERT_HARD ? 0.05 : 0.02);
      }

      setNdvi(clamp(nextNdvi, 0, 1));
    }, 5000);

    return () => { if (tickRef.current) clearInterval(tickRef.current); };
  }, [status, ndvi, waterLvl, fertLvl, overWater, overFert]);

  // Countdown tick
  useEffect(() => {
    if (status !== "running") {
      if (countdownRef.current) clearInterval(countdownRef.current);
      return;
    }
    countdownRef.current = setInterval(() => setTimeLeft((s) => Math.max(0, s - 1)), 1000);
    return () => { if (countdownRef.current) clearInterval(countdownRef.current); };
  }, [status]);

  // Death & win conditions
  useEffect(() => {
    if (status === "running" && health <= 0) setStatus("lose");
  }, [health, status]);
  useEffect(() => {
    if (status === "running" && timeLeft === 0) setStatus(health > 0 ? "win" : "lose");
  }, [timeLeft, status, health]);

  // Tend (energy/XP loop)
  const tend = () => {
    if (status !== "running" || health <= 0) return;
    normalizeOverages(); // different action clears harmful state
    const next = Math.min(energy + 1, 4);
    if (next === 4) {
      const bonus = health > 70 ? 18 : health > 40 ? 14 : 8;
      setXp((x) => x + bonus);
      setEnergy(0);
    } else {
      setEnergy(next);
    }
  };

  // Water (consumes stock, heals via k2, can over-water)
  const water = () => {
    if (status !== "running" || waterStock <= 0) return;
    normalizeOverages("water");
    setWaterStock((s) => s - 1);

    // Apply soil change
    setWaterLvl((w) => Math.min(100, w + WATER_CLICK_WLVL));

    // Healing and immediate over-water penalty
    const soilAfter = WATER_TO_SOIL(Math.min(100, waterLvl + WATER_CLICK_WLVL));
    let delta = K_HEAL * WATER_CLICK_SOIL; // spec healing
    if (soilAfter > OVERWATER_SOIL) {
      const over = soilAfter - OVERWATER_SOIL;
      delta -= over * 0.6;               // immediate penalty
      setOverWater(true);
    } else {
      setOverWater(false);
    }
    setNdvi((n) => clamp(n + delta, 0, 1));
  };

  // Fertilize (consumes stock, heals only if moisture is adequate; can burn)
  const fertilize = () => {
    if (status !== "running" || fertStock <= 0) return;
    normalizeOverages("fert");
    setFertStock((s) => s - 1);

    const soil = WATER_TO_SOIL(waterLvl);
    let delta = K_HEAL * FERT_CLICK_UNITS * (soil >= 0.25 ? 1 : 0.5); // needs adequate moisture
    const fAfter = Math.min(1, fertLvl + FERT_CLICK_UNITS);

    // Over-fert burn
    if (fAfter > FERT_HARD) { delta -= 0.05; setOverFert(true); }
    else if (fAfter > FERT_SOFT) { delta -= 0.02; setOverFert(true); }
    else { setOverFert(false); }

    setFertLvl(fAfter);
    setNdvi((n) => clamp(n + delta, 0, 1));

    // Small XP for using fertilizer
    setXp((x) => x + 10);
  };

  const harvest = () => {
    if (status !== "running" || health <= 0) return;
    normalizeOverages(); // different action clears harmful state
    if (stageIndex === STAGES.length - 1) {
      setXp(0); setEnergy(0);
      setNdvi(NDVI_START);
      setWaterLvl(60); setFertLvl(0.20);
      setWaterStock(WATER_START_STOCK); setFertStock(FERT_START_STOCK);
      setOverWater(false); setOverFert(false);
    }
  };

  const mmss = (s: number) => `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;

  return (
    <SafeAreaView style={styles.root}>
      <ImageBackground source={BG_IMAGE} style={styles.bg} imageStyle={styles.bgImg}>
        {/* Bottom-right HUD (right-aligned) */}
        <View style={styles.hudRight} pointerEvents="box-none">
          <Text style={styles.title}>Palestia Fields</Text>

          {/* Timer + Status */}
          <View style={styles.panel}>
            <Row label="Time Left" value={status === "running" ? mmss(timeLeft) : "--:--"} />
            <Row label="Status" value={status.toUpperCase()} />
          </View>

          {/* Stage & Health */}
          <View style={styles.card}>
            <Text style={styles.stageLine}>
              <Text style={styles.stageIcon}>{stage.icon}</Text> {stage.name}
            </Text>
            <Bar label="Stage" value={stageProgress} tint={COLORS.primary} />
            <View style={{ height: 8 }} />
            <Bar
              label={`Health ${health}%`}
              value={health / 100}
              tint={health > 60 ? COLORS.ok : health > 30 ? COLORS.ctaBorder : COLORS.danger}
            />
          </View>

          {/* Resources + Stats */}
          <View style={styles.statsRow}>
            <Stat label="XP" value={xp} />
            <Stat label="Water Left" value={waterStock} />
            <Stat label="Fertilizer Left" value={fertStock} />
          </View>

          {/* Actions (right-aligned) */}
          <View style={styles.actions}>
            {status !== "running" ? (
              <Button text={status === "win" || status === "lose" ? "Play Again" : "Start (1–3 min)"} onPress={startRun} align="right" />
            ) : (
              <>
                <Button text={energy < 4 ? "Tend (+Energy)" : "Grow (+XP)"} onPress={tend} align="right" />
                <Button text={`Water (${waterStock})`} onPress={water} disabled={waterStock <= 0} variant="ghost" align="right" />
                <Button text={`Fertilize (${fertStock})`} onPress={fertilize} disabled={fertStock <= 0} variant="ghost" align="right" />
                <Button
                  text={stageIndex === STAGES.length - 1 ? "Harvest (Reset Loop)" : "Harvest (Locked)"} disabled={stageIndex !== STAGES.length - 1}
                  onPress={harvest} variant="outline" align="right"
                />
              </>
            )}
          </View>
        </View>

        {(status === "win" || status === "lose") && (
          <View style={styles.overlay}>
            <Text style={styles.overlayText}>{status === "win" ? "You Survived!" : "Game Over"}</Text>
          </View>
        )}
      </ImageBackground>
    </SafeAreaView>
  );
}

/* ---------- UI bits ---------- */
function Row({ label, value }: { label: string; value: number | string }) {
  return (
    <View style={styles.row}>
      <Text style={styles.rowLabel}>{label}</Text>
      <Text style={styles.rowValue}>{String(value)}</Text>
    </View>
  );
}

function Bar({ label, value, tint }: { label: string; value: number; tint: string }) {
  return (
    <View>
      <Text style={styles.barLabel}>{label}</Text>
      <View style={styles.barTrack}>
        <View style={[styles.barFill, { width: `${Math.max(0, Math.min(1, value)) * 100}%`, backgroundColor: tint }]} />
      </View>
    </View>
  );
}

function Stat({ label, value }: { label: string; value: number | string }) {
  return (
    <View style={styles.statBox}>
      <Text style={styles.statLabel}>{label}</Text>
      <Text style={styles.statValue}>{value}</Text>
    </View>
  );
}

function Button({
  text, onPress, variant = "solid", disabled, align = "left",
}: { text: string; onPress: () => void; variant?: "solid" | "outline" | "ghost"; disabled?: boolean; align?: "left" | "right"; }) {
  const styleMap =
    variant === "solid"
      ? [styles.btn, { backgroundColor: COLORS.cta, borderColor: COLORS.ctaBorder }]
      : variant === "outline"
      ? [styles.btn, { backgroundColor: COLORS.white, borderColor: COLORS.ctaBorder }]
      : [styles.btn, { backgroundColor: "transparent", borderColor: COLORS.muted }];
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [
        ...styleMap,
        { opacity: disabled ? 0.5 : pressed ? 0.85 : 1, alignSelf: align === "right" ? "flex-end" : "flex-start" },
      ]}
    >
      <Text style={[styles.btnText, variant !== "solid" && { color: COLORS.textDark }]}>{text}</Text>
    </Pressable>
  );
}

/* ---------- Styles ---------- */
const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: COLORS.bg },
  bg: { flex: 1 },
  bgImg: { resizeMode: "cover" },

  hudRight: {
    position: "absolute",
    right: 12,
    bottom: 18,
    width: 320,
    gap: 12,
    alignItems: "flex-end",
  },

  title: {
    fontSize: 26, fontWeight: "800", color: COLORS.primary,
    textShadowColor: "rgba(0,0,0,0.15)", textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 2
  },

  panel: {
    backgroundColor: "rgba(255,255,255,0.92)",
    borderRadius: 18,
    padding: 12,
    borderWidth: 1,
    borderColor: "#E3D8D3",
    width: "100%",
    gap: 6,
  },

  card: {
    backgroundColor: "rgba(255,255,255,0.92)",
    borderRadius: 18,
    padding: 16,
    shadowColor: "#000",
    shadowOpacity: 0.08,
    shadowRadius: 10,
    elevation: 2,
    width: "100%",
  },

  stageLine: { fontSize: 18, color: COLORS.textDark, marginBottom: 8, fontWeight: "700" },
  stageIcon: { fontSize: 20 },

  barLabel: { fontSize: 12, color: COLORS.muted, marginBottom: 4 },
  barTrack: {
    height: 12, backgroundColor: "#EFE7E2", borderRadius: 999, overflow: "hidden",
    borderWidth: 1, borderColor: "#E3D8D3",
  },
  barFill: { height: "100%" },

  statsRow: { flexDirection: "row", gap: 12, width: "100%", justifyContent: "space-between" },
  statBox: { flex: 1, backgroundColor: "rgba(255,255,255,0.92)", borderRadius: 14, padding: 12, alignItems: "center" },
  statLabel: { color: COLORS.muted, fontSize: 12 },
  statValue: { color: COLORS.textDark, fontSize: 18, fontWeight: "800" },

  actions: { gap: 10, marginTop: 6, width: "100%" },

  btn: { paddingVertical: 12, paddingHorizontal: 14, borderRadius: 14, borderWidth: 2, alignItems: "center" },
  btnText: { color: COLORS.textDark, fontWeight: "800", letterSpacing: 0.5 },

  row: { flexDirection: "row", justifyContent: "space-between" },
  rowLabel: { color: COLORS.muted, fontWeight: "600" },
  rowValue: { color: COLORS.textDark, fontWeight: "800" },

  overlay: {
    position: "absolute", left: 0, right: 0, top: 0, bottom: 0,
    alignItems: "center", justifyContent: "center",
    backgroundColor: "rgba(0,0,0,0.3)"
  },
  overlayText: {
    color: "#fff", fontSize: 28, fontWeight: "900",
    textShadowColor: "rgba(0,0,0,0.5)", textShadowOffset: { width: 0, height: 2 }, textShadowRadius: 4
  },
});
