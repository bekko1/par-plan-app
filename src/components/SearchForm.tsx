"use client";

import { useEffect, useState } from "react";
import {
  DEPARTURE_PRESETS,
  RADIUS_OPTIONS,
  nextSaturdayISO,
  toISODate,
} from "@/lib/ui/presets";
import type { SearchParams } from "@/lib/ui/types";

interface SearchFormProps {
  disabled: boolean;
  onSearch: (params: SearchParams) => void;
  /**
   * 検索済みの条件。比較ページから戻ったときの復元などで
   * 親が検索条件を保持しているとき、入力欄もその条件に合わせる。
   * 変わったときだけ反映するため、検索後の手入力は上書きしない。
   */
  initialParams?: SearchParams | null;
}

/**
 * ゴルフ場検索フォーム。出発地プリセット・プレー日・検索範囲を指定する。
 * 緯度経度の直接入力はなく、駅プリセットから選ぶ(検索半径の中心として使う)。
 */
export default function SearchForm({
  disabled,
  onSearch,
  initialParams,
}: SearchFormProps) {
  const firstPreset = DEPARTURE_PRESETS[0];
  const [departureId, setDepartureId] = useState(firstPreset?.id ?? "");
  const [playDate, setPlayDate] = useState(() => nextSaturdayISO());
  const [radius, setRadius] = useState<number>(50);

  // 検索条件が親から渡されたら入力欄に反映する。
  // (比較ページから戻って復元された場合など)
  useEffect(() => {
    if (!initialParams) return;
    setDepartureId(initialParams.departureId);
    setPlayDate(initialParams.playDate);
    setRadius(initialParams.radius);
  }, [initialParams]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const preset =
      DEPARTURE_PRESETS.find((p) => p.id === departureId) ?? firstPreset;
    if (!preset || !playDate) return;
    onSearch({
      departureId: preset.id,
      latitude: preset.latitude,
      longitude: preset.longitude,
      playDate,
      radius,
    });
  };

  // min-w-0: グリッド項目の既定 min-width:auto だと日付入力の
  // 最小内容幅で列が広がり、枠線がパネルからはみ出すことがある。
  // 項目と入力の両方に min-w-0 を付けて幅に収める。
  const inputClass =
    "w-full min-w-0 rounded-lg border border-neutral-300 bg-white px-3 py-2 text-sm focus:border-green-600 focus:outline-none";

  return (
    <form
      onSubmit={handleSubmit}
      className="rounded-lg border border-neutral-200 bg-white p-4 shadow-sm sm:p-5"
    >
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <label className="block min-w-0">
          <span className="mb-1 block text-xs font-medium text-neutral-600">
            出発地
          </span>
          <select
            className={inputClass}
            value={departureId}
            onChange={(e) => setDepartureId(e.target.value)}
            disabled={disabled}
          >
            {DEPARTURE_PRESETS.map((preset) => (
              <option key={preset.id} value={preset.id}>
                {preset.label}
              </option>
            ))}
          </select>
          <span className="mt-1 block text-[11px] text-neutral-400">
            駅周辺の緯度経度を検索の中心にします
          </span>
        </label>

        <label className="block min-w-0">
          <span className="mb-1 block text-xs font-medium text-neutral-600">
            プレー日
          </span>
          {/*
            WebKitの日付入力は width:100% の指定でも内側のパディング・枠線分
            だけ幅が広がり、パネルからはみ出すことがある（実機で約28px確認）。
            そのため枠線・背景・パディングは外側のspanが持ち、input自体は
            枠線・背景・パディングなしで幅いっぱいに広げる。
          */}
          <span className="block min-w-0 rounded-lg border border-neutral-300 bg-white px-3 py-2 text-sm focus-within:border-green-600">
            <input
              type="date"
              className="w-full min-w-0 border-0 bg-transparent p-0 text-sm focus:outline-none"
              value={playDate}
              min={toISODate(new Date())}
              onChange={(e) => setPlayDate(e.target.value)}
              disabled={disabled}
              required
            />
          </span>
        </label>

        <label className="block min-w-0">
          <span className="mb-1 block text-xs font-medium text-neutral-600">
            検索範囲
          </span>
          <select
            className={inputClass}
            value={radius}
            onChange={(e) => setRadius(Number(e.target.value))}
            disabled={disabled}
          >
            {RADIUS_OPTIONS.map((value) => (
              <option key={value} value={value}>
                {value}km以内
              </option>
            ))}
          </select>
        </label>

        <div className="flex items-end">
          <button
            type="submit"
            disabled={disabled}
            className="w-full rounded-lg bg-green-700 px-4 py-2.5 text-sm font-bold text-white hover:bg-green-800 disabled:cursor-not-allowed disabled:bg-neutral-300"
          >
            {disabled ? "検索中…" : "ゴルフ場を検索"}
          </button>
        </div>
      </div>
    </form>
  );
}
