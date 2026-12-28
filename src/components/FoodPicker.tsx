import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';

import { Food } from '../types';
import { colors, font, rules, spacing } from '../theme';
import { Field } from './ui';
import { matches } from '../logic/search';

export const FoodPicker = ({
  foods,
  exclude = [],
  onPick,
  usage = {},
}: {
  foods: Record<string, Food>;
  exclude?: string[];
  onPick: (food: Food) => void;
  /** foodId → kullanım sayısı; arama boşken en sık kullanılanlar başa alınır. */
  usage?: Record<string, number>;
}) => {
  const [query, setQuery] = useState('');
  const list = useMemo(
    () =>
      Object.values(foods)
        .filter((f) => !exclude.includes(f.id))
        .filter((f) => matches(f.name, query))
        .sort((a, b) => a.name.localeCompare(b.name, 'tr')),
    [foods, exclude, query]
  );
  // Arama boşken: en sık kullanılan (en fazla 5) başta, ardından geri kalanı alfabetik.
  const frequent = useMemo(
    () =>
      query.trim()
        ? []
        : list
            .filter((f) => (usage[f.id] ?? 0) > 0)
            .sort((a, b) => (usage[b.id] ?? 0) - (usage[a.id] ?? 0))
            .slice(0, 5),
    [list, usage, query]
  );
  const rest = frequent.length ? list.filter((f) => !frequent.includes(f)) : list;
  const item = (f: Food) => (
    <Pressable
      key={f.id}
      onPress={() => onPick(f)}
      style={({ pressed }) => [
        {
          backgroundColor: pressed ? colors.hover : colors.surface,
          borderWidth: rules.strong,
          borderColor: colors.ink,
          padding: spacing.md,
        },
      ]}
    >
      <Text style={font.bodyStrong}>{f.name}</Text>
      <Text style={font.tiny}>
        100 {f.unit}: {f.kcal} kcal · P {f.protein} · K {f.carbs} · Y {f.fat}
      </Text>
    </Pressable>
  );

  return (
    <View style={{ gap: spacing.sm }}>
      <Field value={query} onChangeText={setQuery} placeholder="Besin ara…" />
      <ScrollView style={{ maxHeight: 220 }} nestedScrollEnabled keyboardShouldPersistTaps="handled">
        <View style={{ gap: 6 }}>
          {frequent.length ? <Text style={font.labelSm}>Sık kullanılan</Text> : null}
          {frequent.map(item)}
          {frequent.length && rest.length ? <Text style={[font.labelSm, { marginTop: 4 }]}>Tümü</Text> : null}
          {rest.map(item)}
          {list.length === 0 ? <Text style={font.small}>Eşleşen besin yok.</Text> : null}
        </View>
      </ScrollView>
    </View>
  );
};
