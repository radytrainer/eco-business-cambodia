import { describe, expect, it } from 'vitest';
import { CALCULATORS, normalizeInputs, runCalculator } from './index';

describe('calculators', () => {
  it('plastic bottles: 2/day fully replaced', () => {
    const { result } = runCalculator('plastic-bottles', { bottlesPerDay: 2, switchPercent: 100 });
    expect(result.itemsAvoidedPerYear).toBe(730);
    expect(result.wasteKgPerYear).toBeCloseTo(730 * 0.015, 2);
    expect(result.moneyUsdPerYear).toBeCloseTo(730 * 0.45, 2);
    expect(result.projection).toHaveLength(5);
    expect(result.projection[4]!.wasteKg).toBeCloseTo(result.wasteKgPerYear * 5, 1);
  });

  it('uses overridden coefficients', () => {
    const { result } = runCalculator('plastic-bags', { bagsPerWeek: 10, refusePercent: 100 }, { bagWeightKg: 0.01 });
    expect(result.wasteKgPerYear).toBeCloseTo(5.2, 2);
    expect(result.moneyUsdPerYear).toBeNull();
  });

  it('clamps inputs to declared range', () => {
    const def = CALCULATORS.find((c) => c.slug === 'coffee-cups')!;
    expect(normalizeInputs(def, { cupsPerDay: 999, daysPerWeek: -3 })).toEqual({ cupsPerDay: 20, daysPerWeek: 1 });
  });

  it('never returns negative savings', () => {
    const { result } = runCalculator('coffee-cups', { cupsPerDay: 0, daysPerWeek: 1 });
    expect(result.moneyUsdPerYear).toBe(0);
  });

  it('rejects unknown calculators', () => {
    expect(() => runCalculator('nope', {})).toThrow();
  });

  it('every calculator computes with defaults', () => {
    for (const def of CALCULATORS) {
      const { result } = runCalculator(def.slug, {});
      expect(result.wasteKgPerYear).toBeGreaterThanOrEqual(0);
    }
  });
});
