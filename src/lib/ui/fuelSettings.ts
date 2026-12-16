import {
  FUEL_EFFICIENCY_KM_PER_LITER_DEFAULT,
  FUEL_PRICE_YEN_PER_LITER_DEFAULT,
} from "@/lib/transport/haversine";
import type { FuelSettings } from "@/lib/ui/types";

/** 燃費設定のlocalStorageキー。サーバーには送らない(プライバシー方針)。 */
export const FUEL_SETTINGS_KEY = "parplan:transport-settings";

export const DEFAULT_FUEL_SETTINGS: FuelSettings = {
  fuelPriceYenPerLiter: FUEL_PRICE_YEN_PER_LITER_DEFAULT,
  fuelEfficiencyKmPerLiter: FUEL_EFFICIENCY_KM_PER_LITER_DEFAULT,
};

/** 燃費設定をlocalStorageから読む。なければデフォルト。 */
export function loadFuelSettings(): FuelSettings {
  try {
    const raw = localStorage.getItem(FUEL_SETTINGS_KEY);
    if (!raw) return DEFAULT_FUEL_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<FuelSettings>;
    const price = Number(parsed.fuelPriceYenPerLiter);
    const efficiency = Number(parsed.fuelEfficiencyKmPerLiter);
    return {
      fuelPriceYenPerLiter:
        price >= 50 && price <= 500
          ? price
          : DEFAULT_FUEL_SETTINGS.fuelPriceYenPerLiter,
      fuelEfficiencyKmPerLiter:
        efficiency >= 3 && efficiency <= 50
          ? efficiency
          : DEFAULT_FUEL_SETTINGS.fuelEfficiencyKmPerLiter,
    };
  } catch {
    return DEFAULT_FUEL_SETTINGS;
  }
}

/** 燃費設定をlocalStorageに保存する。失敗は無視する。 */
export function saveFuelSettings(settings: FuelSettings): void {
  try {
    localStorage.setItem(FUEL_SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // 保存失敗は無視する(表示には影響しない)
  }
}
