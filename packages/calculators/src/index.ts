/**
 * Environmental calculators: pure functions shared by API, web and mobile.
 *
 * IMPORTANT: default coefficients are ILLUSTRATIVE PLACEHOLDERS for development.
 * Administrators must replace them with sourced values (admin → calculators),
 * which creates a new coefficient version. Results are estimates, not measurements.
 */

export type Audience = 'INDIVIDUAL' | 'BUSINESS';

export interface InputSpec {
  key: string;
  labelEn: string;
  labelKm: string;
  unitEn: string;
  unitKm: string;
  default: number;
  min: number;
  max: number;
  step: number;
}

export interface CoefficientSpec {
  key: string;
  labelEn: string;
  unit: string;
  default: number;
}

export interface CalculationResult {
  /** single-use items avoided per year */
  itemsAvoidedPerYear: number;
  /** kg of waste avoided per year */
  wasteKgPerYear: number;
  /** USD saved per year (null when not applicable) */
  moneyUsdPerYear: number | null;
  /** kg CO2-equivalent avoided per year (estimate) */
  co2eKgPerYear: number;
  /** cumulative projection for charts, years 1..5 */
  projection: { year: number; wasteKg: number; moneyUsd: number | null; co2eKg: number }[];
}

export interface CalculatorDefinition {
  slug: string;
  audience: Audience;
  inputs: InputSpec[];
  coefficients: CoefficientSpec[];
  compute: (inputs: Record<string, number>, coefficients: Record<string, number>) => CalculationResult;
}

const round = (n: number, d = 2) => Math.round(n * 10 ** d) / 10 ** d;

function project(waste: number, money: number | null, co2: number): CalculationResult['projection'] {
  return [1, 2, 3, 4, 5].map((year) => ({
    year,
    wasteKg: round(waste * year),
    moneyUsd: money === null ? null : round(money * year),
    co2eKg: round(co2 * year),
  }));
}

function finalize(items: number, wasteKg: number, money: number | null, co2: number): CalculationResult {
  const m = money === null ? null : Math.max(0, money);
  return {
    itemsAvoidedPerYear: Math.round(Math.max(0, items)),
    wasteKgPerYear: round(Math.max(0, wasteKg)),
    moneyUsdPerYear: m === null ? null : round(m),
    co2eKgPerYear: round(Math.max(0, co2)),
    projection: project(Math.max(0, wasteKg), m, Math.max(0, co2)),
  };
}

/** Merge user inputs with defaults and clamp to the declared range. */
export function normalizeInputs(def: CalculatorDefinition, raw: Record<string, number>): Record<string, number> {
  const out: Record<string, number> = {};
  for (const spec of def.inputs) {
    const v = Number.isFinite(raw[spec.key]) ? (raw[spec.key] as number) : spec.default;
    out[spec.key] = Math.min(spec.max, Math.max(spec.min, v));
  }
  return out;
}

export function defaultCoefficients(def: CalculatorDefinition): Record<string, number> {
  return Object.fromEntries(def.coefficients.map((c) => [c.key, c.default]));
}

const c = (coeffs: Record<string, number>, key: string) => {
  const v = coeffs[key];
  if (v === undefined || !Number.isFinite(v)) throw new Error(`Missing coefficient: ${key}`);
  return v;
};

// ---------------------------------------------------------------------------

export const plasticBottles: CalculatorDefinition = {
  slug: 'plastic-bottles',
  audience: 'INDIVIDUAL',
  inputs: [
    { key: 'bottlesPerDay', labelEn: 'Plastic water bottles you buy per day', labelKm: 'ចំនួនដបទឹកប្លាស្ទិកដែលអ្នកទិញក្នុងមួយថ្ងៃ', unitEn: 'bottles', unitKm: 'ដប', default: 2, min: 0, max: 50, step: 1 },
    { key: 'switchPercent', labelEn: 'Share replaced by a refillable bottle', labelKm: 'ភាគរយដែលជំនួសដោយដបអាចចាក់បំពេញឡើងវិញ', unitEn: '%', unitKm: '%', default: 100, min: 0, max: 100, step: 5 },
  ],
  coefficients: [
    { key: 'bottleWeightKg', labelEn: 'Weight of one 500 ml PET bottle incl. cap', unit: 'kg', default: 0.015 },
    { key: 'bottlePriceUsd', labelEn: 'Average retail price of a 500 ml bottle', unit: 'USD', default: 0.5 },
    { key: 'refillCostUsd', labelEn: 'Cost of a 500 ml refill', unit: 'USD', default: 0.05 },
    { key: 'co2ePerBottleKg', labelEn: 'Life-cycle emissions per bottle', unit: 'kg CO2e', default: 0.08 },
  ],
  compute(inputs, k) {
    const items = inputs.bottlesPerDay! * 365 * (inputs.switchPercent! / 100);
    return finalize(
      items,
      items * c(k, 'bottleWeightKg'),
      items * (c(k, 'bottlePriceUsd') - c(k, 'refillCostUsd')),
      items * c(k, 'co2ePerBottleKg'),
    );
  },
};

export const coffeeCups: CalculatorDefinition = {
  slug: 'coffee-cups',
  audience: 'INDIVIDUAL',
  inputs: [
    { key: 'cupsPerDay', labelEn: 'Take-away drinks per day', labelKm: 'ភេសជ្ជៈខ្ចប់យកទៅក្នុងមួយថ្ងៃ', unitEn: 'cups', unitKm: 'កែវ', default: 1, min: 0, max: 20, step: 1 },
    { key: 'daysPerWeek', labelEn: 'Days per week', labelKm: 'ចំនួនថ្ងៃក្នុងមួយសប្តាហ៍', unitEn: 'days', unitKm: 'ថ្ងៃ', default: 5, min: 1, max: 7, step: 1 },
  ],
  coefficients: [
    { key: 'cupWeightKg', labelEn: 'Weight of cup + lid + straw', unit: 'kg', default: 0.015 },
    { key: 'co2ePerCupKg', labelEn: 'Life-cycle emissions per single-use cup set', unit: 'kg CO2e', default: 0.03 },
    { key: 'discountPerCupUsd', labelEn: 'Typical bring-your-own-cup discount', unit: 'USD', default: 0.25 },
    { key: 'reusableCupCostUsd', labelEn: 'Cost of a reusable cup (one-off)', unit: 'USD', default: 8 },
  ],
  compute(inputs, k) {
    const items = inputs.cupsPerDay! * inputs.daysPerWeek! * 52;
    return finalize(
      items,
      items * c(k, 'cupWeightKg'),
      items * c(k, 'discountPerCupUsd') - c(k, 'reusableCupCostUsd'),
      items * c(k, 'co2ePerCupKg'),
    );
  },
};

export const plasticBags: CalculatorDefinition = {
  slug: 'plastic-bags',
  audience: 'INDIVIDUAL',
  inputs: [
    { key: 'bagsPerWeek', labelEn: 'Plastic bags you receive per week', labelKm: 'ថង់ប្លាស្ទិកដែលអ្នកទទួលបានក្នុងមួយសប្តាហ៍', unitEn: 'bags', unitKm: 'ថង់', default: 20, min: 0, max: 500, step: 1 },
    { key: 'refusePercent', labelEn: 'Share you could refuse with a reusable bag', labelKm: 'ភាគរយដែលអ្នកអាចបដិសេធដោយប្រើកាបូបប្រើឡើងវិញ', unitEn: '%', unitKm: '%', default: 80, min: 0, max: 100, step: 5 },
  ],
  coefficients: [
    { key: 'bagWeightKg', labelEn: 'Average weight of a thin plastic bag', unit: 'kg', default: 0.006 },
    { key: 'plasticCo2ePerKg', labelEn: 'Emissions per kg of plastic produced and disposed', unit: 'kg CO2e/kg', default: 2.5 },
  ],
  compute(inputs, k) {
    const items = inputs.bagsPerWeek! * 52 * (inputs.refusePercent! / 100);
    const waste = items * c(k, 'bagWeightKg');
    return finalize(items, waste, null, waste * c(k, 'plasticCo2ePerKg'));
  },
};

export const wasteReduction: CalculatorDefinition = {
  slug: 'waste-reduction',
  audience: 'INDIVIDUAL',
  inputs: [
    { key: 'householdSize', labelEn: 'People in your household', labelKm: 'ចំនួនមនុស្សក្នុងគ្រួសារ', unitEn: 'people', unitKm: 'នាក់', default: 4, min: 1, max: 30, step: 1 },
    { key: 'compostPercent', labelEn: 'Share of food waste you compost', labelKm: 'ភាគរយកាកសំណល់អាហារដែលធ្វើជីកំប៉ុស', unitEn: '%', unitKm: '%', default: 50, min: 0, max: 100, step: 5 },
    { key: 'recyclePercent', labelEn: 'Share of recyclables you separate', labelKm: 'ភាគរយវត្ថុកែច្នៃដែលអ្នកញែកចេញ', unitEn: '%', unitKm: '%', default: 50, min: 0, max: 100, step: 5 },
  ],
  coefficients: [
    { key: 'wasteKgPerPersonDay', labelEn: 'Household waste per person per day', unit: 'kg', default: 0.8 },
    { key: 'organicShare', labelEn: 'Organic share of household waste', unit: 'fraction', default: 0.55 },
    { key: 'recyclableShare', labelEn: 'Recyclable share of household waste', unit: 'fraction', default: 0.2 },
    { key: 'landfillCo2ePerKg', labelEn: 'Emissions per kg of mixed waste landfilled', unit: 'kg CO2e/kg', default: 0.5 },
  ],
  compute(inputs, k) {
    const total = inputs.householdSize! * c(k, 'wasteKgPerPersonDay') * 365;
    const diverted =
      total * c(k, 'organicShare') * (inputs.compostPercent! / 100) +
      total * c(k, 'recyclableShare') * (inputs.recyclePercent! / 100);
    return finalize(0, diverted, null, diverted * c(k, 'landfillCo2ePerKg'));
  },
};

export const reusablePackaging: CalculatorDefinition = {
  slug: 'reusable-packaging',
  audience: 'BUSINESS',
  inputs: [
    { key: 'ordersPerDay', labelEn: 'Take-away / delivery orders per day', labelKm: 'ការបញ្ជាទិញខ្ចប់យកទៅ/ដឹកជញ្ជូនក្នុងមួយថ្ងៃ', unitEn: 'orders', unitKm: 'ការបញ្ជាទិញ', default: 100, min: 0, max: 10000, step: 10 },
    { key: 'reusablePercent', labelEn: 'Share of orders switched to reusable packaging', labelKm: 'ភាគរយការបញ្ជាទិញដែលប្តូរទៅវេចខ្ចប់ប្រើឡើងវិញ', unitEn: '%', unitKm: '%', default: 30, min: 0, max: 100, step: 5 },
    { key: 'operatingDays', labelEn: 'Operating days per year', labelKm: 'ថ្ងៃប្រតិបត្តិការក្នុងមួយឆ្នាំ', unitEn: 'days', unitKm: 'ថ្ងៃ', default: 330, min: 1, max: 366, step: 1 },
  ],
  coefficients: [
    { key: 'singleUseCostUsd', labelEn: 'Single-use packaging cost per order', unit: 'USD', default: 0.15 },
    { key: 'singleUseWeightKg', labelEn: 'Single-use packaging weight per order', unit: 'kg', default: 0.03 },
    { key: 'reusableUnitCostUsd', labelEn: 'Cost of one reusable container', unit: 'USD', default: 2.5 },
    { key: 'reuseCycles', labelEn: 'Uses before a reusable container is replaced', unit: 'uses', default: 50 },
    { key: 'washCostUsd', labelEn: 'Washing / logistics cost per reuse', unit: 'USD', default: 0.03 },
    { key: 'plasticCo2ePerKg', labelEn: 'Emissions per kg of packaging produced and disposed', unit: 'kg CO2e/kg', default: 2.5 },
  ],
  compute(inputs, k) {
    const items = inputs.ordersPerDay! * inputs.operatingDays! * (inputs.reusablePercent! / 100);
    const reusableCostPerUse = c(k, 'reusableUnitCostUsd') / Math.max(1, c(k, 'reuseCycles')) + c(k, 'washCostUsd');
    const waste = items * c(k, 'singleUseWeightKg');
    return finalize(
      items,
      waste,
      items * (c(k, 'singleUseCostUsd') - reusableCostPerUse),
      waste * c(k, 'plasticCo2ePerKg'),
    );
  },
};

export const CALCULATORS: CalculatorDefinition[] = [
  plasticBottles,
  coffeeCups,
  plasticBags,
  wasteReduction,
  reusablePackaging,
];

export function getCalculator(slug: string): CalculatorDefinition | undefined {
  return CALCULATORS.find((d) => d.slug === slug);
}

/** Validate inputs + coefficients and run the calculation. */
export function runCalculator(
  slug: string,
  rawInputs: Record<string, number>,
  coefficients?: Record<string, number>,
): { inputs: Record<string, number>; result: CalculationResult } {
  const def = getCalculator(slug);
  if (!def) throw new Error(`Unknown calculator: ${slug}`);
  const inputs = normalizeInputs(def, rawInputs);
  const coeffs = { ...defaultCoefficients(def), ...(coefficients ?? {}) };
  return { inputs, result: def.compute(inputs, coeffs) };
}
