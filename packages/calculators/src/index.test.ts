import { describe, expect, it } from 'vitest';
import { CALCULATORS, RETIRED_CALCULATORS, normalizeInputs, runCalculator, runDefinition } from './index';

const retired = (slug: string) => RETIRED_CALCULATORS.find((d) => d.slug === slug)!;

describe('calculators', () => {
  it('plastic bottles: 2/day fully replaced', () => {
    const { result } = runDefinition(retired('plastic-bottles'), { bottlesPerDay: 2, switchPercent: 100 });
    expect(result.itemsAvoidedPerYear).toBe(730);
    expect(result.wasteKgPerYear).toBeCloseTo(730 * 0.015, 2);
    expect(result.moneyUsdPerYear).toBeCloseTo(730 * 0.45, 2);
    expect(result.projection).toHaveLength(5);
    expect(result.projection[4]!.wasteKg).toBeCloseTo(result.wasteKgPerYear * 5, 1);
  });

  it('uses overridden coefficients', () => {
    const { result } = runDefinition(retired('plastic-bags'), { bagsPerWeek: 10, refusePercent: 100 }, { bagWeightKg: 0.01 });
    expect(result.wasteKgPerYear).toBeCloseTo(5.2, 2);
    expect(result.moneyUsdPerYear).toBeNull();
  });

  it('clamps inputs to declared range', () => {
    const def = retired('coffee-cups');
    expect(normalizeInputs(def, { cupsPerDay: 999, daysPerWeek: -3 })).toEqual({ cupsPerDay: 20, daysPerWeek: 1 });
  });

  it('never returns negative savings', () => {
    const { result } = runDefinition(retired('coffee-cups'), { cupsPerDay: 0, daysPerWeek: 1 });
    expect(result.moneyUsdPerYear).toBe(0);
  });

  it('rejects unknown and retired calculators', () => {
    expect(() => runCalculator('nope', {})).toThrow();
    expect(() => runCalculator('plastic-bottles', {})).toThrow();
  });

  it('shows only the coffee shop and hotel calculators, in that order', () => {
    expect(CALCULATORS.map((d) => d.slug)).toEqual(['coffee-shop-cups', 'hotel-bottles']);
  });

  it('every calculator computes with defaults', () => {
    for (const def of [...CALCULATORS, ...RETIRED_CALCULATORS]) {
      const { result } = runDefinition(def, {});
      expect(result.wasteKgPerYear).toBeGreaterThanOrEqual(0);
    }
  });

  // Cases checked against the original website's calculators (Calconic), 2026-12-14.
  const line = (r: ReturnType<typeof runCalculator>['result'], key: string) => r.report!.find((l) => l.key === key)!.value;

  it('hotel bottles: old-site defaults', () => {
    const { result } = runCalculator('hotel-bottles', {});
    expect(line(result, 'bottlesPerYear')).toBe(10950);
    expect(line(result, 'bottledWaterCost')).toBe(2190);
    expect(line(result, 'bottlesToBuy')).toBe(60);
    expect(line(result, 'reusablesCost')).toBe(108);
    expect(line(result, 'refillCost')).toBe(273.75);
    expect(line(result, 'firstYearSavings')).toBe(1808.25); // old site: $1,808.25
    expect(line(result, 'laterYearSavings')).toBe(1916.25);
  });

  it('hotel bottles: owner test (10 rooms, 70%, 4 bottles, $0.20, $1.90, $1.00)', () => {
    const { result } = runCalculator('hotel-bottles', { rooms: 10, occupancyPercent: 70, bottlesPerRoom: 4, bottlePriceUsd: 0.2, reusableBottlePriceUsd: 1.9, jugPriceUsd: 1 });
    expect(line(result, 'bottlesPerYear')).toBe(10220);
    expect(line(result, 'bottledWaterCost')).toBe(2044);
    expect(line(result, 'bottlesToBuy')).toBe(48);
    expect(line(result, 'reusablesCost')).toBe(91.2);
    expect(line(result, 'refillCost')).toBe(255.5);
    expect(line(result, 'firstYearSavings')).toBe(1697.3); // old site: $1,697.30
    expect(line(result, 'laterYearSavings')).toBe(1788.5);
    expect(result.projection[1]!.moneyUsd).toBe(3485.8); // first year + one later year
  });

  it('coffee shop cups: old-site defaults, cups bought in whole units', () => {
    const { result } = runCalculator('coffee-shop-cups', {});
    expect(line(result, 'cupsPerYear')).toBe(9125);
    expect(line(result, 'cupsCost')).toBe(1095);
    expect(line(result, 'cupsToBuy')).toBe(8); // old site showed 8 but charged for 7.5
    expect(line(result, 'reusablesCost')).toBe(16);
    expect(line(result, 'cupsSaved')).toBe(5475);
    expect(line(result, 'firstYearSavings')).toBe(641); // old site: $642 (7.5 cups)
    expect(line(result, 'laterYearSavings')).toBe(657);
  });

  it('coffee shop cups: owner test (50 cups, 70%, $0.15, $2.50)', () => {
    const { result } = runCalculator('coffee-shop-cups', { cupsPerDay: 50, insidePercent: 70, cupPriceUsd: 0.15, reusableCupPriceUsd: 2.5 });
    expect(line(result, 'cupsPerYear')).toBe(18250);
    expect(line(result, 'cupsCost')).toBe(2737.5);
    expect(line(result, 'cupsToBuy')).toBe(18);
    expect(line(result, 'reusablesCost')).toBe(45);
    expect(line(result, 'cupsSaved')).toBe(12775);
    expect(line(result, 'firstYearSavings')).toBe(1871.25); // old site: $1,872.50 (17.5 cups)
    expect(line(result, 'laterYearSavings')).toBe(1916.25);
  });

  it('business calculators: every input belongs to a declared section', () => {
    for (const def of CALCULATORS.filter((d) => d.sections)) {
      const keys = def.sections!.map((x) => x.key);
      expect(def.inputs.every((i) => i.section && keys.includes(i.section))).toBe(true);
      expect(runCalculator(def.slug, {}).result.report!.every((l) => keys.includes(l.section))).toBe(true);
    }
  });
});
