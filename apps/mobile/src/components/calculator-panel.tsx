import { MaterialCommunityIcons } from '@expo/vector-icons';
import * as React from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import { getCalculator, runCalculator, type CalculatorDefinition, type InputSpec, type ReportLine } from '@eco/calculators';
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
  const def = getCalculator(calc.slug);
  if (!def) return null;
  // Business calculators from the original website keep its section-by-section layout.
  return def.sections ? <SectionedPanel calc={calc} def={def} /> : <StandardPanel calc={calc} def={def} />;
}

/** Prices start as "0.20" rather than "0.2". */
const initialText = (i: InputSpec) => (i.step < 1 ? i.default.toFixed(2) : String(i.default));
const toNumbers = (raw: Record<string, string>) => Object.fromEntries(Object.entries(raw).map(([k, v]) => [k, Number(v.replace(',', '.')) || 0]));

function NumberField({ spec, value, onChange }: { spec: InputSpec; value: string; onChange: (v: string) => void }) {
  const { locale } = useI18n();
  const label = locale === 'km' ? spec.labelKm : spec.labelEn;
  const unit = locale === 'km' ? spec.unitKm : spec.unitEn;
  return (
    <View style={{ gap: 6 }}>
      <Text style={s.label}>{label}</Text>
      <View style={s.inputWrap}>
        <TextInput keyboardType="decimal-pad" value={value} onChangeText={onChange} style={s.input} accessibilityLabel={`${label} (${unit})`} selectTextOnFocus />
        <Text style={s.unit} numberOfLines={1}>{unit}</Text>
      </View>
    </View>
  );
}

function SectionedPanel({ calc, def }: { calc: CalculatorDto; def: CalculatorDefinition }) {
  const { t, locale } = useI18n();
  const km = locale === 'km';
  const [raw, setRaw] = React.useState<Record<string, string>>(() => Object.fromEntries(def.inputs.map((i) => [i.key, initialText(i)])));
  const { result } = runCalculator(def.slug, toNumbers(raw), calc.coefficients);
  const tag = km ? 'km-KH' : 'en-US';
  const num = (n: number, d = 0) => n.toLocaleString(tag, { minimumFractionDigits: d, maximumFractionDigits: d });
  const usd = (n: number) => `${n < 0 ? '−' : ''}$${num(Math.abs(n), 2)}`;
  const value = (l: ReportLine) => (l.format === 'usd' ? usd(l.value) : num(l.value));
  const lines = result.report ?? [];
  const savingsSection = def.sections!.find((x) => x.key === 'savings');
  const five = result.projection[result.projection.length - 1];
  const impact: { icon: IconName; label: string; value: string }[] = [
    { icon: 'counter', label: t('itemsSaved'), value: num(result.itemsAvoidedPerYear) },
    { icon: 'delete-outline', label: t('plasticAvoided'), value: `${num(result.wasteKgPerYear, 1)} kg` },
    { icon: 'molecule-co2', label: t('co2'), value: `${num(result.co2eKgPerYear, 1)} kg CO₂e` },
  ];

  return (
    <View style={{ gap: 16 }}>
      {def.sections!.filter((x) => x.key !== 'savings').map((section) => {
        const sectionLines = lines.filter((l) => l.section === section.key);
        return (
          <View key={section.key} style={[s.card, { paddingBottom: sectionLines.length ? 0 : 16, overflow: 'hidden' }]}>
            <Text style={s.cardTitle} accessibilityRole="header">{km ? section.titleKm : section.titleEn}</Text>
            {def.inputs.filter((i) => i.section === section.key).map((i) => (
              <NumberField key={i.key} spec={i} value={raw[i.key] ?? ''} onChange={(v) => setRaw((x) => ({ ...x, [i.key]: v }))} />
            ))}
            {sectionLines.length > 0 && (
              <View style={s.lines} accessibilityLiveRegion="polite">
                {sectionLines.map((l, n) => (
                  <View key={l.key} style={[s.line, n > 0 && s.lineBorder]}>
                    <Text style={s.lineLabel}>{km ? l.labelKm : l.labelEn}</Text>
                    {(km ? l.noteKm : l.noteEn) ? <Text style={s.lineNote}>{km ? l.noteKm : l.noteEn}</Text> : null}
                    <Text style={[s.lineValue, l.emphasis && s.lineValueBig]}>
                      {value(l)}
                      {l.perYear || l.oneOff ? <Text style={s.lineSuffix}>{`  ${l.perYear ? t('perYearSuffix') : t('oneOff')}`}</Text> : null}
                    </Text>
                  </View>
                ))}
              </View>
            )}
          </View>
        );
      })}

      <View style={[s.result, { marginTop: 0 }]} accessibilityLiveRegion="polite">
        <MaterialCommunityIcons name="piggy-bank-outline" size={130} color="rgba(255,255,255,0.06)" style={{ position: 'absolute', right: -16, bottom: -18 }} />
        <Text style={s.resultKicker}>{km ? savingsSection?.titleKm : savingsSection?.titleEn}</Text>
        {lines.filter((l) => l.section === 'savings').map((l, n) => (
          <View key={l.key} style={[{ marginTop: 14 }, n > 0 && s.savingsDivider]}>
            <Text style={s.tileLabel}>{km ? l.labelKm : l.labelEn}</Text>
            <Text style={[s.tileValue, l.emphasis && { fontSize: 34 }]} numberOfLines={1} adjustsFontSizeToFit>
              {usd(l.value)}{l.perYear ? <Text style={{ fontSize: 14, fontWeight: '500' }}>{`  ${t('perYearSuffix')}`}</Text> : null}
            </Text>
            {(km ? l.noteKm : l.noteEn) ? <Text style={[s.tileLabel, { fontSize: 12 }]}>{km ? l.noteKm : l.noteEn}</Text> : null}
          </View>
        ))}
        {five?.moneyUsd != null && (
          <View style={s.five}>
            <MaterialCommunityIcons name="calendar-range" size={18} color="#fff" />
            <Text style={s.fiveText}><Text style={{ fontWeight: '800' }}>{t('fiveYearSavings')}: </Text>{usd(five.moneyUsd)}</Text>
          </View>
        )}
      </View>

      <View style={[s.card, { gap: 12 }]}>
        <Text style={[s.cardTitle, { fontSize: 15 }]}>{t('impactTitle')}</Text>
        {impact.map((x) => (
          <View key={x.label} style={s.impactRow}>
            <View style={s.impactIcon}><MaterialCommunityIcons name={x.icon} size={18} color={colors.brandDark} /></View>
            <Text style={s.impactLabel}>{x.label}</Text>
            <Text style={s.impactValue}>{x.value}</Text>
          </View>
        ))}
      </View>

      <Text style={[s.disclaimer, { marginTop: 0 }]}>{t('businessDisclaimer')} (v{calc.coefficientVersion})</Text>
    </View>
  );
}

function StandardPanel({ calc, def }: { calc: CalculatorDto; def: CalculatorDefinition }) {
  const { t, locale } = useI18n();
  const [raw, setRaw] = React.useState<Record<string, string>>(() => Object.fromEntries(def.inputs.map((i) => [i.key, String(i.default)])));

  const { result } = runCalculator(def.slug, toNumbers(raw), calc.coefficients);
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
        {def.inputs.map((i) => (
          <NumberField key={i.key} spec={i} value={raw[i.key] ?? ''} onChange={(v) => setRaw((x) => ({ ...x, [i.key]: v }))} />
        ))}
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
  lines: { marginHorizontal: -16, marginTop: 2, backgroundColor: '#eef6f0', borderTopWidth: 1, borderColor: '#d5e8db' },
  line: { paddingHorizontal: 16, paddingVertical: 12, gap: 2 },
  lineBorder: { borderTopWidth: 1, borderColor: '#d5e8db' },
  lineLabel: { fontSize: 14, fontWeight: '600', color: colors.ink },
  lineNote: { fontSize: 12, color: colors.muted, lineHeight: 17 },
  lineValue: { marginTop: 2, fontSize: 20, fontWeight: '800', color: colors.brandDark },
  lineValueBig: { fontSize: 26 },
  lineSuffix: { fontSize: 12, fontWeight: '500', color: colors.muted },
  savingsDivider: { paddingTop: 14, borderTopWidth: 1, borderColor: 'rgba(255,255,255,0.15)' },
  impactRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  impactIcon: { width: 32, height: 32, borderRadius: 8, backgroundColor: '#eef6f0', alignItems: 'center', justifyContent: 'center' },
  impactLabel: { flex: 1, fontSize: 13.5, color: colors.muted },
  impactValue: { fontSize: 14, fontWeight: '700', color: colors.ink },
});
