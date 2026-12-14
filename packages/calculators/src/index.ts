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
  /** Section the input belongs to (calculators with `sections` only). */
  section?: string;
}

/** A titled block of inputs and results, e.g. "About your hotel", "About reusables". */
export interface SectionSpec {
  key: string;
  titleEn: string;
  titleKm: string;
}

/** One labelled result line, shown in its section (calculators with `sections` only). */
export interface ReportLine {
  section: string;
  key: string;
  labelEn: string;
  labelKm: string;
  value: number;
  format: 'count' | 'usd';
  perYear?: boolean;
  /** One-off cost (shown as such). */
  oneOff?: boolean;
  /** The headline figure of its section. */
  emphasis?: boolean;
  /** How the figure is worked out, in plain words. */
  noteEn?: string;
  noteKm?: string;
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
  /** Section-by-section figures (calculators with `sections`): the business calculators' own layout. */
  report?: ReportLine[];
}

export interface CalculatorDefinition {
  slug: string;
  audience: Audience;
  /** Default name and description; administrators can change them (stored in the database). */
  nameEn: string;
  nameKm: string;
  descriptionEn: string;
  descriptionKm: string;
  /** When set, inputs and results are shown in these sections, in this order. */
  sections?: SectionSpec[];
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
  nameEn: 'Plastic Bottle Calculator',
  nameKm: 'ម៉ាស៊ីនគណនាដបប្លាស្ទិក',
  descriptionEn: 'See how much plastic and money you save by refilling your own bottle.',
  descriptionKm: 'មើលថាតើអ្នកសន្សំប្លាស្ទិក និងប្រាក់បានប៉ុន្មាន ដោយចាក់ទឹកបំពេញដបផ្ទាល់ខ្លួន។',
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
  nameEn: 'Coffee Cup Calculator',
  nameKm: 'ម៉ាស៊ីនគណនាកែវកាហ្វេ',
  descriptionEn: 'Estimate the waste avoided by bringing a reusable cup.',
  descriptionKm: 'ប៉ាន់ស្មានសំណល់ដែលជៀសវាងបាន ដោយយកកែវប្រើឡើងវិញមក។',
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
  nameEn: 'Plastic Bag Calculator',
  nameKm: 'ម៉ាស៊ីនគណនាថង់ប្លាស្ទិក',
  descriptionEn: 'How many plastic bags could you refuse in a year?',
  descriptionKm: 'តើអ្នកអាចបដិសេធថង់ប្លាស្ទិកបានប៉ុន្មានក្នុងមួយឆ្នាំ?',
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
  nameEn: 'Household Waste Reduction Calculator',
  nameKm: 'ម៉ាស៊ីនគណនាការកាត់បន្ថយសំណល់គ្រួសារ',
  descriptionEn: 'Estimate how much waste your household keeps out of landfill by composting and recycling.',
  descriptionKm: 'ប៉ាន់ស្មានបរិមាណសំណល់ដែលគ្រួសាររបស់អ្នកមិនបញ្ជូនទៅកន្លែងចាក់សំរាម។',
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
  nameEn: 'Reusable Packaging Savings Calculator',
  nameKm: 'ម៉ាស៊ីនគណនាការសន្សំពីការវេចខ្ចប់ប្រើឡើងវិញ',
  descriptionEn: 'For restaurants and shops: compare single-use and reusable take-away packaging.',
  descriptionKm: 'សម្រាប់ភោជនីយដ្ឋាន និងហាង៖ ប្រៀបធៀបការវេចខ្ចប់ប្រើតែម្តង និងប្រើឡើងវិញ។',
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

// ---------------------------------------------------------------------------
// Business calculators carried over from the original website (same formulas and default prices),
// with two deliberate changes agreed with the owner: reusables are bought in whole units, and the
// savings are split into the first year (includes buying the reusables) and every year after.

/** Round a purchase up to whole units (tolerates floating-point noise such as 60.000000001). */
const wholeUnits = (n: number) => Math.max(0, Math.ceil(n - 1e-9));

/** Totals over years 1..5 when year 1 carries a one-off purchase. */
function projectWithPurchase(firstYearUsd: number, laterYearUsd: number, wasteKg: number, co2: number): CalculationResult['projection'] {
  return [1, 2, 3, 4, 5].map((year) => ({
    year,
    wasteKg: round(wasteKg * year),
    moneyUsd: round(firstYearUsd + laterYearUsd * (year - 1)),
    co2eKg: round(co2 * year),
  }));
}

const BUSINESS_SECTIONS: SectionSpec[] = [
  { key: 'reusables', titleEn: 'About reusables', titleKm: 'អំពីរបស់ប្រើឡើងវិញ' },
  { key: 'savings', titleEn: 'Your savings', titleKm: 'ប្រាក់ដែលអ្នកសន្សំបាន' },
];

const savingsLines = (firstYear: number, laterYear: number): ReportLine[] => [
  {
    section: 'savings', key: 'firstYearSavings', format: 'usd', emphasis: true,
    labelEn: 'Saved in the first year', labelKm: 'សន្សំបានក្នុងឆ្នាំដំបូង',
    noteEn: 'After paying for the reusables', noteKm: 'បន្ទាប់ពីចំណាយទិញរបស់ប្រើឡើងវិញ',
    value: round(firstYear),
  },
  {
    section: 'savings', key: 'laterYearSavings', format: 'usd', perYear: true,
    labelEn: 'Saved every year after', labelKm: 'សន្សំបានរៀងរាល់ឆ្នាំបន្ទាប់',
    value: round(laterYear),
  },
];

export const hotelBottles: CalculatorDefinition = {
  slug: 'hotel-bottles',
  nameEn: 'Hotel Water Bottle Calculator',
  nameKm: 'ម៉ាស៊ីនគណនាដបទឹកក្នុងសណ្ឋាគារ',
  descriptionEn: 'Environmental and financial impact of single-use water bottles in hotel rooms, and what reusable bottles refilled from 20 L water save.',
  descriptionKm: 'ផលប៉ះពាល់បរិស្ថាន និងហិរញ្ញវត្ថុនៃដបទឹកប្រើតែម្តងក្នុងបន្ទប់សណ្ឋាគារ និងប្រាក់ដែលសន្សំបានដោយប្រើដបប្រើឡើងវិញ ចាក់ពីទឹកធុង ២០ លីត្រ។',
  audience: 'BUSINESS',
  sections: [{ key: 'situation', titleEn: 'About your hotel', titleKm: 'អំពីសណ្ឋាគាររបស់អ្នក' }, ...BUSINESS_SECTIONS],
  inputs: [
    { section: 'situation', key: 'rooms', labelEn: 'Number of rooms', labelKm: 'ចំនួនបន្ទប់', unitEn: 'rooms', unitKm: 'បន្ទប់', default: 25, min: 1, max: 2000, step: 1 },
    { section: 'situation', key: 'occupancyPercent', labelEn: 'Average occupancy rate', labelKm: 'អត្រាស្នាក់នៅជាមធ្យម', unitEn: '%', unitKm: '%', default: 60, min: 0, max: 100, step: 1 },
    { section: 'situation', key: 'bottlesPerRoom', labelEn: 'Bottles per occupied room per day', labelKm: 'ចំនួនដបក្នុងមួយបន្ទប់ក្នុងមួយថ្ងៃ', unitEn: 'bottles', unitKm: 'ដប', default: 2, min: 0, max: 20, step: 1 },
    { section: 'situation', key: 'bottlePriceUsd', labelEn: 'Your cost per bottle (500 ml)', labelKm: 'តម្លៃដបទឹកមួយ (៥០០ មីលីលីត្រ)', unitEn: 'USD', unitKm: 'ដុល្លារ', default: 0.2, min: 0, max: 5, step: 0.01 },
    { section: 'reusables', key: 'reusableBottlePriceUsd', labelEn: 'Cost of one reusable bottle', labelKm: 'តម្លៃដបប្រើឡើងវិញមួយ', unitEn: 'USD', unitKm: 'ដុល្លារ', default: 1.8, min: 0, max: 50, step: 0.05 },
    { section: 'reusables', key: 'jugPriceUsd', labelEn: 'Cost of 20 L bottled water', labelKm: 'តម្លៃទឹកធុង ២០ លីត្រ', unitEn: 'USD', unitKm: 'ដុល្លារ', default: 1, min: 0, max: 20, step: 0.05 },
  ],
  coefficients: [
    { key: 'bottleLitres', labelEn: 'Water in one single-use bottle', unit: 'L', default: 0.5 },
    { key: 'jugLitres', labelEn: 'Water in one large refill jug', unit: 'L', default: 20 },
    { key: 'spareFactor', labelEn: 'Reusable bottles bought per bottle in use (1.2 = 20% spare)', unit: '×', default: 1.2 },
    { key: 'bottleWeightKg', labelEn: 'Weight of one 500 ml PET bottle incl. cap', unit: 'kg', default: 0.015 },
    { key: 'co2ePerBottleKg', labelEn: 'Life-cycle emissions per bottle', unit: 'kg CO2e', default: 0.08 },
  ],
  compute(inputs, k) {
    const bottlesPerYear = Math.round(inputs.rooms! * (inputs.occupancyPercent! / 100) * inputs.bottlesPerRoom! * 365);
    const bottledWaterCost = bottlesPerYear * inputs.bottlePriceUsd!;
    const toBuy = wholeUnits(inputs.rooms! * inputs.bottlesPerRoom! * c(k, 'spareFactor'));
    const reusablesCost = toBuy * inputs.reusableBottlePriceUsd!;
    const refillCost = ((bottlesPerYear * c(k, 'bottleLitres')) / c(k, 'jugLitres')) * inputs.jugPriceUsd!;
    const laterYear = bottledWaterCost - refillCost;
    const firstYear = laterYear - reusablesCost;
    const wasteKg = bottlesPerYear * c(k, 'bottleWeightKg');
    const co2 = bottlesPerYear * c(k, 'co2ePerBottleKg');
    const base = finalize(bottlesPerYear, wasteKg, laterYear, co2);
    return {
      ...base,
      projection: projectWithPurchase(firstYear, laterYear, base.wasteKgPerYear, base.co2eKgPerYear),
      report: [
        { section: 'situation', key: 'bottlesPerYear', format: 'count', perYear: true, labelEn: 'Bottles you discard each year', labelKm: 'ដបដែលអ្នកបោះចោលក្នុងមួយឆ្នាំ', value: bottlesPerYear },
        { section: 'situation', key: 'bottledWaterCost', format: 'usd', perYear: true, emphasis: true, labelEn: 'Your cost of bottled water', labelKm: 'ចំណាយលើទឹកដបរបស់អ្នក', value: round(bottledWaterCost) },
        {
          section: 'reusables', key: 'bottlesToBuy', format: 'count', labelEn: 'Reusable bottles to purchase', labelKm: 'ដបប្រើឡើងវិញដែលត្រូវទិញ',
          noteEn: 'Rooms × bottles per room, plus 20% spare', noteKm: 'បន្ទប់ × ដបក្នុងមួយបន្ទប់ បូកបន្ថែម ២០% សម្រាប់បម្រុង', value: toBuy,
        },
        { section: 'reusables', key: 'reusablesCost', format: 'usd', oneOff: true, labelEn: 'Cost of the reusable bottles', labelKm: 'តម្លៃដបប្រើឡើងវិញ', value: round(reusablesCost) },
        { section: 'reusables', key: 'refillCost', format: 'usd', perYear: true, labelEn: 'Cost of water from 20 L jugs', labelKm: 'តម្លៃទឹកពីធុង ២០ លីត្រ', value: round(refillCost) },
        ...savingsLines(firstYear, laterYear),
      ],
    };
  },
};

export const coffeeShopCups: CalculatorDefinition = {
  slug: 'coffee-shop-cups',
  nameEn: 'Coffee Shop Cup Calculator',
  nameKm: 'ម៉ាស៊ីនគណនាកែវសម្រាប់ហាងកាហ្វេ',
  descriptionEn: 'Environmental and financial impact of single-use cups in coffee shops, and what reusable cups and glasses for customers drinking inside save.',
  descriptionKm: 'ផលប៉ះពាល់បរិស្ថាន និងហិរញ្ញវត្ថុនៃកែវប្រើតែម្តងក្នុងហាងកាហ្វេ និងប្រាក់ដែលសន្សំបានដោយប្រើកែវប្រើឡើងវិញសម្រាប់ភ្ញៀវដែលញ៉ាំក្នុងហាង។',
  audience: 'BUSINESS',
  sections: [{ key: 'situation', titleEn: 'About your shop', titleKm: 'អំពីហាងរបស់អ្នក' }, ...BUSINESS_SECTIONS],
  inputs: [
    { section: 'situation', key: 'cupsPerDay', labelEn: 'Plastic cups you use each day', labelKm: 'កែវប្លាស្ទិកដែលអ្នកប្រើក្នុងមួយថ្ងៃ', unitEn: 'cups', unitKm: 'កែវ', default: 25, min: 0, max: 5000, step: 1 },
    { section: 'situation', key: 'insidePercent', labelEn: 'Customers who drink inside your shop', labelKm: 'ភ្ញៀវដែលញ៉ាំភេសជ្ជៈក្នុងហាង', unitEn: '%', unitKm: '%', default: 60, min: 0, max: 100, step: 1 },
    { section: 'situation', key: 'cupPriceUsd', labelEn: 'What you pay for each plastic cup', labelKm: 'តម្លៃកែវប្លាស្ទិកមួយ', unitEn: 'USD', unitKm: 'ដុល្លារ', default: 0.12, min: 0, max: 2, step: 0.01 },
    { section: 'reusables', key: 'reusableCupPriceUsd', labelEn: 'Cost of a reusable cup or glass', labelKm: 'តម្លៃកែវប្រើឡើងវិញមួយ', unitEn: 'USD', unitKm: 'ដុល្លារ', default: 2, min: 0, max: 50, step: 0.05 },
  ],
  coefficients: [
    { key: 'reusablesPerInsideCup', labelEn: 'Reusable cups bought per cup served inside each day (0.5 = each is washed and reused)', unit: '×', default: 0.5 },
    { key: 'cupWeightKg', labelEn: 'Weight of cup + lid + straw', unit: 'kg', default: 0.015 },
    { key: 'co2ePerCupKg', labelEn: 'Life-cycle emissions per single-use cup set', unit: 'kg CO2e', default: 0.03 },
  ],
  compute(inputs, k) {
    const inside = inputs.insidePercent! / 100;
    const cupsPerYear = Math.round(inputs.cupsPerDay! * 365);
    const cupsCost = cupsPerYear * inputs.cupPriceUsd!;
    const toBuy = wholeUnits(inputs.cupsPerDay! * inside * c(k, 'reusablesPerInsideCup'));
    const reusablesCost = toBuy * inputs.reusableCupPriceUsd!;
    const cupsSaved = Math.round(cupsPerYear * inside);
    const laterYear = cupsSaved * inputs.cupPriceUsd!;
    const firstYear = laterYear - reusablesCost;
    const wasteKg = cupsSaved * c(k, 'cupWeightKg');
    const co2 = cupsSaved * c(k, 'co2ePerCupKg');
    const base = finalize(cupsSaved, wasteKg, laterYear, co2);
    return {
      ...base,
      projection: projectWithPurchase(firstYear, laterYear, base.wasteKgPerYear, base.co2eKgPerYear),
      report: [
        { section: 'situation', key: 'cupsPerYear', format: 'count', perYear: true, labelEn: 'Cups you put in landfill each year', labelKm: 'កែវដែលអ្នកបោះចោលក្នុងមួយឆ្នាំ', value: cupsPerYear },
        { section: 'situation', key: 'cupsCost', format: 'usd', perYear: true, emphasis: true, labelEn: 'Your cost of plastic cups', labelKm: 'ចំណាយលើកែវប្លាស្ទិករបស់អ្នក', value: round(cupsCost) },
        {
          section: 'reusables', key: 'cupsToBuy', format: 'count', labelEn: 'Cups or glasses to purchase', labelKm: 'កែវប្រើឡើងវិញដែលត្រូវទិញ',
          noteEn: 'Half the cups served inside each day: each one is washed and reused', noteKm: 'ពាក់កណ្តាលនៃកែវដែលប្រើក្នុងហាងក្នុងមួយថ្ងៃ៖ កែវនីមួយៗត្រូវលាង ហើយប្រើឡើងវិញ', value: toBuy,
        },
        { section: 'reusables', key: 'reusablesCost', format: 'usd', oneOff: true, labelEn: 'Total cost of reusables', labelKm: 'តម្លៃសរុបនៃកែវប្រើឡើងវិញ', value: round(reusablesCost) },
        { section: 'reusables', key: 'cupsSaved', format: 'count', perYear: true, labelEn: 'Cups saved from landfill', labelKm: 'កែវដែលមិនត្រូវបោះចោល', value: cupsSaved },
        ...savingsLines(firstYear, laterYear),
      ],
    };
  },
};

/**
 * The calculators on the site, in display order (the API applies it to the database at start-up).
 * Only the two from the original website are shown for now.
 */
export const CALCULATORS: CalculatorDefinition[] = [coffeeShopCups, hotelBottles];

/**
 * Not shown on the site or in the app (2026-12-14), but kept so they can come back: move one into
 * CALCULATORS to show it again. Their database rows and past results are kept.
 */
export const RETIRED_CALCULATORS: CalculatorDefinition[] = [reusablePackaging, plasticBottles, coffeeCups, plasticBags, wasteReduction];

/** Default methodology text (English) listing the coefficients; administrators can rewrite it. */
export function defaultMethodologyEn(def: CalculatorDefinition): string {
  const lines = def.coefficients.map((x) => `- **${x.labelEn}**: ${x.default} ${x.unit}`).join('\n');
  const how = def.sections
    ? 'This calculator uses the figures you enter (your prices and quantities) together with the assumptions below. The first year includes buying the reusables; later years do not.'
    : 'This calculator multiplies your inputs by the coefficients below to estimate yearly figures, then projects them over five years.';
  return `${how}\n\n${lines}\n\n**Important:** these are estimates based on average assumptions, not independently verified measurements. Real impact depends on local conditions, product types and disposal routes. Default coefficients are placeholders pending review by the platform team; the version number shows which set of assumptions produced each result.`;
}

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
  return runDefinition(def, rawInputs, coefficients);
}

/** Same as runCalculator, for a definition at hand (including retired ones). */
export function runDefinition(
  def: CalculatorDefinition,
  rawInputs: Record<string, number>,
  coefficients?: Record<string, number>,
): { inputs: Record<string, number>; result: CalculationResult } {
  const inputs = normalizeInputs(def, rawInputs);
  const coeffs = { ...defaultCoefficients(def), ...(coefficients ?? {}) };
  return { inputs, result: def.compute(inputs, coeffs) };
}
