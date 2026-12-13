import React, { useEffect, useState } from 'react';
import { Alert, Platform, Pressable, StyleSheet, Switch, Text, View } from 'react-native';

import { LineChart } from './charts';
import { TrashIcon } from './icons';
import { Button, NumberStepper, Row, Section } from './ui';
import { ARM_LEGACY_BEFORE } from '../data/seed';
import { addDays, formatRelative, formatShort, todayKey } from '../logic/date';
import { MEASURE_LABEL, MeasureKey, cm, fourWeekAverage, series } from '../logic/measurements';
import { useStore } from '../store/store';
import { colors, font, fonts, spacing } from '../theme';

const confirmDelete = (message: string, onOk: () => void) => {
  if (Platform.OS === 'web') {
    // eslint-disable-next-line no-alert
    if (typeof window !== 'undefined' && window.confirm(message)) onOk();
    return;
  }
  Alert.alert('Ölçümü sil', message, [
    { text: 'Vazgeç', style: 'cancel' },
    { text: 'Sil', style: 'destructive', onPress: onOk },
  ]);
};

export const MEASURE_NOTE =
  'Cuma sabahı, tuvaletten sonra, aç karnına, tartıldıktan hemen sonra. Kol: bükülü ve kasılı, en kalın nokta, hep aynı kol. Bel: göbek deliği hizası, nefes normal verilmişken, karın içeri çekilmeden.';

/** Kol / bel grafiği: ölçüm noktaları + 4 haftalık hareketli ortalama; eski koşullar soluk. */
const MeasureChart = ({ k }: { k: MeasureKey }) => {
  const all = useStore((s) => s.measurements ?? {});
  const list = series(all, k);
  const hasLegacy = list.some((e) => e.legacy);
  const current = list.filter((e) => !e.legacy);
  const last = current[current.length - 1];
  const avg = last ? fourWeekAverage(all, k, last.date) : null;
  return (
    <View style={{ gap: 4, marginTop: spacing.sm }}>
      <Row style={{ justifyContent: 'space-between', alignItems: 'baseline' }}>
        <Text style={font.h3}>{MEASURE_LABEL[k]}</Text>
        <Text style={[font.small, font.num]}>
          {last ? `${cm(last.value)} · 4 hf ort. ${avg === null ? '—' : cm(avg)}` : 'Henüz ölçüm yok'}
        </Text>
      </Row>
      <LineChart
        labels={list.map((e) => formatShort(e.date))}
        unit="cm"
        decimals={1}
        height={150}
        series={[
          ...(hasLegacy
            ? [{ name: 'Farklı koşullarda ölçüldü', color: colors.faintInk, values: list.map((e) => (e.legacy ? e.value : null)) }]
            : []),
          { name: 'Haftalık ölçüm', color: colors.ink, values: list.map((e) => (e.legacy ? null : e.value)), width: 1.5 },
          {
            name: '4 haftalık ortalama',
            color: colors.accent,
            values: list.map((e) => (e.legacy ? null : fourWeekAverage(all, k, e.date))),
            width: 2.5,
          },
        ]}
      />
      {hasLegacy ? (
        <Text style={font.tiny}>
          Soluk noktalar: {formatShort(ARM_LEGACY_BEFORE)} öncesi, farklı koşullarda ölçüldü — ortalamaya ve
          karşılaştırmaya katılmaz.
        </Text>
      ) : null}
    </View>
  );
};

/** Haftalık vücut ölçümleri: kol ve bel (haftalık), göğüs (aylık, isteğe bağlı). */
export const BodyMeasurements = () => {
  const state = useStore();
  const all = state.measurements ?? {};
  const [date, setDate] = useState(todayKey());
  const existing = all[date];
  const lastOf = (k: MeasureKey) => {
    const l = series(all, k).filter((e) => !e.legacy);
    return l.length ? l[l.length - 1].value : undefined;
  };
  const [arm, setArm] = useState<number>(existing?.arm ?? lastOf('arm') ?? 35);
  const [waist, setWaist] = useState<number>(existing?.waist ?? lastOf('waist') ?? 80);
  const [withChest, setWithChest] = useState<boolean>(existing?.chest !== undefined);
  const [chest, setChest] = useState<number>(existing?.chest ?? lastOf('chest') ?? 100);
  const [saved, setSaved] = useState(false);

  // Tarih değişince o günün kaydını forma getir.
  useEffect(() => {
    const e = all[date];
    if (e?.arm !== undefined) setArm(e.arm);
    if (e?.waist !== undefined) setWaist(e.waist);
    setWithChest(e?.chest !== undefined);
    if (e?.chest !== undefined) setChest(e.chest);
    setSaved(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [date]);

  const entries = Object.entries(all).sort(([a], [b]) => (a < b ? 1 : -1));
  const fmtEntry = (m: { arm?: number; waist?: number; chest?: number }) =>
    (['arm', 'waist', 'chest'] as MeasureKey[])
      .filter((k) => m[k] !== undefined)
      .map((k) => `${MEASURE_LABEL[k]} ${cm(m[k] as number)}`)
      .join(' · ');

  return (
    <Section>
      <Text style={font.h3}>Vücut ölçümleri</Text>
      <Text style={styles.note}>{MEASURE_NOTE}</Text>

      <MeasureChart k="arm" />
      <MeasureChart k="waist" />

      <View style={styles.dateRow}>
        <Pressable onPress={() => setDate((d) => addDays(d, -1))} hitSlop={10} accessibilityLabel="Önceki gün">
          <Text style={styles.nav}>‹</Text>
        </Pressable>
        <Text style={font.bodyStrong}>
          {formatRelative(date)} · {formatShort(date)}
        </Text>
        <Pressable
          onPress={() => setDate((d) => (d < todayKey() ? addDays(d, 1) : d))}
          hitSlop={10}
          disabled={date >= todayKey()}
          accessibilityLabel="Sonraki gün"
        >
          <Text style={[styles.nav, date >= todayKey() ? { color: colors.ruleLight } : null]}>›</Text>
        </Pressable>
      </View>

      <Text style={font.label}>Kol (cm)</Text>
      <NumberStepper value={arm} onChange={setArm} step={0.1} min={20} max={70} decimals={1} suffix="cm" />
      <Text style={font.label}>Bel (cm)</Text>
      <NumberStepper value={waist} onChange={setWaist} step={0.5} min={50} max={150} decimals={1} suffix="cm" />
      <Row style={{ justifyContent: 'space-between', alignItems: 'center' }}>
        <Text style={font.label}>Göğüs (cm) · aylık, isteğe bağlı</Text>
        <Switch
          value={withChest}
          onValueChange={setWithChest}
          trackColor={{ true: colors.accent, false: colors.ruleLight }}
          accessibilityLabel="Göğüs ölçümü ekle"
        />
      </Row>
      {withChest ? (
        <NumberStepper value={chest} onChange={setChest} step={0.5} min={60} max={160} decimals={1} suffix="cm" />
      ) : null}
      <Button
        title={saved ? 'Kaydedildi ✓' : existing ? 'Güncelle' : 'Kaydet'}
        variant="ink"
        onPress={() => {
          state.setMeasurement(date, { arm, waist, chest: withChest ? chest : undefined });
          setSaved(true);
        }}
      />

      {entries.length > 0 ? (
        <Text style={[font.tiny, { marginTop: spacing.sm }]}>Düzeltmek için bir ölçüme dokun; forma yüklenir.</Text>
      ) : null}
      {entries.slice(0, 8).map(([d, m]) => (
        <Row key={d} style={d === date ? { ...styles.item, ...styles.itemActive } : styles.item} gap={spacing.sm}>
          <Pressable
            style={{ flex: 1, flexDirection: 'row', gap: spacing.sm }}
            onPress={() => setDate(d)}
            accessibilityRole="button"
            accessibilityLabel={`${formatShort(d)} ölçümünü düzenle`}
          >
            <Text style={[font.small, { width: 52 }]}>{formatShort(d)}</Text>
            <Text style={[font.small, font.num, { flex: 1, color: colors.ink }]}>{fmtEntry(m)}</Text>
          </Pressable>
          <Pressable
            onPress={() =>
              confirmDelete(`${formatShort(d)} ölçümü (${fmtEntry(m)}) silinsin mi?`, () => state.removeMeasurement(d))
            }
            hitSlop={8}
            accessibilityLabel={`${formatShort(d)} ölçümünü sil`}
          >
            <TrashIcon size={15} color={colors.muted} />
          </Pressable>
        </Row>
      ))}
    </Section>
  );
};

const styles = StyleSheet.create({
  note: {
    fontFamily: fonts.medium,
    fontSize: 12.5,
    lineHeight: 18,
    color: colors.ink,
    backgroundColor: colors.tint,
    borderLeftWidth: 4,
    borderLeftColor: colors.ink,
    padding: 10,
  },
  dateRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: spacing.md,
  },
  nav: { fontFamily: fonts.black, fontSize: 20, color: colors.ink, paddingHorizontal: 6 },
  item: { paddingVertical: 6, paddingHorizontal: 6, alignItems: 'center' },
  itemActive: { backgroundColor: colors.tint },
});
