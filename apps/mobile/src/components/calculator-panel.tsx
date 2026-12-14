import { MaterialCommunityIcons } from '@expo/vector-icons';
import * as React from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import { getCalculator, runCalculator } from '@eco/calculators';
import type { CalculatorDto } from '@eco/shared-types';
import { useI18n } from '@/lib/i18n';
import { colors } from '@/lib/theme';

type IconName = keyof typeof MaterialCommunityIcons.glyphMap;

/**
 * The calculator itself: inputs first, results update live underneath in a highlighted card.
 * Used by the Calculators tab (under the calculator cards) and by the single-calculator screen.
 * Give it key={calc.slug} so switching calculators starts from the new one's defaults.
 */
export function CalculatorPanel({ calc }: { calc: CalculatorDto }) {
  const { t, locale } = useI18n();
  const def = getCalculator(calc.slug);
  const [raw, setRaw] = React.useState<Record<string, string>>(() => Object.fromEntries((def?.inputs ?? []).map((i) => [i.key, String(i.default)])));
  if (!def) return null;

  const inputs = Object.fromEntries(Object.entries(raw).map(([k, v]) => [k, Number(v.replace(',', '.')) || 0]));
  const { result } = runCalculator(def.slug, inputs, calc.coefficients);
  const fmt = (n: number, d = 1) => n.toLocaleString(locale === 'km' ? 'km-KH' : 'en-US', { maximumFractionDigits: d });
  const five = result.projection[result.projection.length - 1];
  const tiles: { icon: IconName; label: string; value: string }[] = [
    { icon: 'delete-outline', label: t('waste'), value: `${fmt(result.wasteKgPerYear)} kg` },
    { icon: 'molecule-co2', label: t('co2'), value: `${fmt(result.co2eKgPerYear)} kg` },
    { icon: 'counter', label: t('items'), value: fmt(result.itemsAvoidedPerYear, 0) },
    ...(result.moneyUsdPerYear != null ? [{ icon: 'cash' as IconName, label: t('money'), value: `$${fmt(result.moneyUsdPerYear, 0)}` }] : []),
  ];

  return (
    <View>
      <View style={s.card}>
        <Text style={s.cardTitle}>{t('yourNumbers')}</Text>
        {def.inputs.map((i) => {
          const label = locale === 'km' ? i.labelKm : i.labelEn;
          const unit = locale === 'km' ? i.unitKm : i.unitEn;
          return (
            <View key={i.key} style={{ gap: 6 }}>
              <Text style={s.label}>{label}</Text>
              <View style={s.inputWrap}>
                <TextInput keyboardType="decimal-pad" value={raw[i.key] ?? ''} onChangeText={(v) => setRaw((x) => ({ ...x, [i.key]: v }))} style={s.input}
                  accessibilityLabel={`${label} (${unit})`} selectTextOnFocus />
                <Text style={s.unit} numberOfLines={1}>{unit}</Text>
              </View>
            </View>
          );
        })}
      </View>

      <View style={s.result} accessibilityLiveRegion="polite">
        <MaterialCommunityIcons name="leaf" size={130} color="rgba(255,255,255,0.06)" style={{ position: 'absolute', right: -16, top: -18 }} />
        <Text style={s.resultKicker}>{t('yourImpact')}</Text>
        <View style={s.tiles}>
          {tiles.map((x) => (
            <View key={x.label} style={s.tile}>
              <MaterialCommunityIcons name={x.icon} size={20} color="#a7e3bd" />
              <Text style={s.tileValue} numberOfLines={1} adjustsFontSizeToFit>{x.value}</Text>
              <Text style={s.tileLabel} numberOfLines={2}>{x.label}</Text>
            </View>
          ))}
        </View>
        {five && (
          <View style={s.five}>
            <MaterialCommunityIcons name="calendar-range" size={18} color="#fff" />
            <Text style={s.fiveText}>
              <Text style={{ fontWeight: '800' }}>{t('fiveYears')}: </Text>
              {fmt(five.wasteKg)} kg · {fmt(five.co2eKg)} kg CO₂e{five.moneyUsd != null ? ` · $${fmt(five.moneyUsd, 0)}` : ''}
            </Text>
          </View>
        )}
      </View>

      <Text style={s.disclaimer}>{t('disclaimer')} (v{calc.coefficientVersion})</Text>
    </View>
  );
}

const s = StyleSheet.create({
  card: { marginHorizontal: 16, backgroundColor: colors.surface, borderRadius: 20, padding: 16, gap: 14, borderWidth: 1, borderColor: colors.line, shadowColor: '#000', shadowOpacity: 0.08, shadowRadius: 12, shadowOffset: { width: 0, height: 4 }, elevation: 3 },
  cardTitle: { fontSize: 17, fontWeight: '800', color: colors.ink },
  label: { fontSize: 14, fontWeight: '600', color: colors.ink },
  inputWrap: { flexDirection: 'row', alignItems: 'center', minHeight: 52, borderWidth: 1.5, borderColor: colors.lineStrong, borderRadius: 12, backgroundColor: colors.surface, paddingHorizontal: 14 },
  input: { flex: 1, fontSize: 18, fontWeight: '700', color: colors.ink, minHeight: 48 },
  unit: { fontSize: 13, color: colors.muted, marginLeft: 8, maxWidth: '50%' },
  result: { marginHorizontal: 16, marginTop: 16, backgroundColor: colors.brandDark, borderRadius: 20, padding: 18, overflow: 'hidden' },
  resultKicker: { color: 'rgba(255,255,255,0.85)', fontSize: 13, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.6 },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 14 },
  tile: { flexBasis: '47%', flexGrow: 1, backgroundColor: 'rgba(255,255,255,0.08)', borderRadius: 14, padding: 12, gap: 4 },
  tileValue: { color: '#fff', fontSize: 24, fontWeight: '800' },
  tileLabel: { color: 'rgba(255,255,255,0.8)', fontSize: 12.5 },
  five: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 14, paddingTop: 14, borderTopWidth: 1, borderColor: 'rgba(255,255,255,0.15)' },
  fiveText: { flex: 1, color: '#fff', fontSize: 13.5, lineHeight: 19 },
  disclaimer: { marginHorizontal: 16, marginTop: 14, fontSize: 12, color: colors.muted, lineHeight: 18 },
});
