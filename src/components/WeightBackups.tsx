import React from 'react';
import { Alert, Platform, Text, View } from 'react-native';

import { Button, Card, DataRow } from './ui';
import { formatShort } from '../logic/date';
import { formatKg } from '../logic/weight';
import { useStore } from '../store/store';
import { colors, font, spacing } from '../theme';

const confirm = (message: string, onOk: () => void) => {
  if (Platform.OS === 'web') {
    // eslint-disable-next-line no-alert
    if (typeof window !== 'undefined' && window.confirm(message)) onOk();
    return;
  }
  Alert.alert('Yedeğe geri dön', message, [
    { text: 'Vazgeç', style: 'cancel' },
    { text: 'Geri yükle', onPress: onOk },
  ]);
};

/** Toplu kilo düzeltmelerinden önce alınan yedekler: önce/sonra örnekleri ve geri yükleme. */
export const WeightBackups = () => {
  const backups = useStore((s) => s.weightBackups ?? []);
  const weights = useStore((s) => s.weights);
  const restore = useStore((s) => s.restoreWeightBackup);
  if (backups.length === 0) return null;

  return (
    <Card>
      <Text style={font.h3}>Kilo yedekleri</Text>
      {backups.map((b) => {
        const dates = Object.keys(b.weights).sort((a, c) => (a < c ? 1 : -1));
        const changed = dates.filter((d) => weights[d] !== undefined && weights[d] !== b.weights[d]);
        return (
          <View key={b.id} style={{ gap: spacing.xs ?? 4 }}>
            <Text style={font.bodyStrong}>{b.label}</Text>
            <Text style={font.tiny}>
              {formatShort(b.createdAt.slice(0, 10))} tarihinde alındı · {dates.length} kayıt
              {b.restoredAt ? ` · ${formatShort(b.restoredAt.slice(0, 10))} tarihinde geri yüklendi` : ''}
            </Text>
            {changed.slice(0, 5).map((d) => (
              <DataRow
                key={d}
                label={formatShort(d)}
                value={`${formatKg(b.weights[d])} → ${formatKg(weights[d])} kg`}
                strong
              />
            ))}
            {changed.length > 5 ? <Text style={font.tiny}>… ve {changed.length - 5} kayıt daha</Text> : null}
            {changed.length > 0 ? (
              <Button
                title="Bu yedeğe geri dön"
                variant="ghost"
                onPress={() =>
                  confirm(
                    `${changed.length} kilo kaydı yedekteki (düzeltme öncesi) değerlerine dönecek. Yedekten sonra girdiğin kayıtlara dokunulmaz.`,
                    () => restore(b.id)
                  )
                }
              />
            ) : (
              <Text style={[font.small, { color: colors.muted }]}>Kayıtlar yedekle aynı.</Text>
            )}
          </View>
        );
      })}
    </Card>
  );
};
