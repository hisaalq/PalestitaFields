// src/game/gameParams.ts
// Central place for all tunable game values + small helpers.
// Everything is documented with units so designers can tweak without touching logic.

export type GameParams = {
    ndvi: {
      /** Starting NDVI (0..1). Health is NDVI×100. */
      start: number;
      /** Damage per unit |optimalSoil - soil| applied each tick. */
      kDamage: number;
      /** Healing per action unit (water/fert/tend). */
      kHeal: number;
      /** Soil threshold where over‑watering penalties kick in (m³/m³). */
      overWaterSoil: number;
      /** Seconds between plant ticks (soil drift, leach, damage). */
      tickSeconds: number;
    };
  
    soil: {
      /** Target soil moisture (m³/m³). */
      optimal: number;
      /** Convert visible water level (0..100) → soil moisture (0..0.5 m³/m³). */
      waterToSoil: (waterLevel: number) => number;
      /** Convert soil moisture (0..0.5) → visible water level (0..100). */
      soilToWater: (soil: number) => number;
      /** Soil moisture added by one Water action (m³/m³). */
      perClickSoil: number;
      /** Natural water level drift per tick (points of 100). */
      levelDriftPerTick: number;
    };
  
    fert: {
      /** Fertility units added per Fertilize action (0..1). */
      perClickUnits: number;
      /** Fertility leach per tick (0..1). */
      leachPerTick: number;
      /** Soft / hard burn thresholds; safe snap level (0..1). */
      soft: number;
      hard: number;
      safe: number;
      /** Continuous penalty per tick when over‑fertilized (soft/hard). */
      continuousSoft: number;
      continuousHard: number;
    };
  
    penalties: {
      /** Immediate NDVI penalty scale when watering above overWaterSoil. */
      waterImmediateScale: number;
      /** Continuous NDVI penalty scale each tick when still over‑watered. */
      waterContinuousScale: number;
    };
  
    stocks: {
      /** Starting number of Water actions available this run. */
      water: number;
      /** Starting number of Fertilize actions available this run. */
      fertilizer: number;
    };
  
    derived: {
      /** Water level points added by one Water action (points of 100). */
      waterClickLevel: number;
      /** Water level that maps to a safe soil snap (< overWaterSoil). */
      waterSafeLevel: number;
    };
  };
  
  // --- Core conversions (kept here so math lives with params) ---
  const waterToSoil = (w: number) => 5 * (clamp01(w / 100)); // 100 → 0.5 m³/m³
  const soilToWater = (s: number) => clamp01(s / 5) * 100;   // 0.5 → 100
  
  // Helper
  function clamp01(n: number) { return Math.max(0, Math.min(1, n)); }
  
  // === Default tuning (matches the last integrated build) ===
  export const params: GameParams = {
    ndvi: {
      start: 0.75,
      kDamage: 0.5,
      kHeal: 0.1,
      overWaterSoil: 0.35,
      tickSeconds: 5,
    },
    soil: {
      optimal: 0.30,
      waterToSoil,
      soilToWater,
      perClickSoil: 0.03,
      levelDriftPerTick: 5, // water level points lost every tick
    },
    fert: {
      perClickUnits: 0.02,
      leachPerTick: 0.01,
      soft: 0.30,
      hard: 0.50,
      safe: 0.25,
      continuousSoft: 0.02,
      continuousHard: 0.05,
    },
    penalties: {
      waterImmediateScale: 0.6,
      waterContinuousScale: 0.3,
    },
    stocks: {
      water: 8,
      fertilizer: 6,
    },
    derived: {
      waterClickLevel: soilToWater(0.03), // ≈ 6
      waterSafeLevel: soilToWater(0.33),  // ≈ 66 → below overWaterSoil
    },
  };
  
  // Re‑exports for convenience in screens/systems
  export const toSoil = (waterLevel: number) => params.soil.waterToSoil(waterLevel);
  export const toWater = (soil: number) => params.soil.soilToWater(soil);
  