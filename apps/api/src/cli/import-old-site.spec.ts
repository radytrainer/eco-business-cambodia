import { decodeEntities, ecoKey, ECO_ALIASES, ECO_FIELDS, findPin, findTwin, nameKey, type Twin, isPublished, list, normFacebook, provinceFor, text, topicCategory, toUrl } from './import-old-site';

describe('old-site import rules', () => {
  it('maps old city names to provinces, splitting "Kampot & Kep" by coordinates', () => {
    expect(provinceFor('Phnom Penh')).toBe('phnom-penh');
    expect(provinceFor('Sihanouk Ville & Islands')).toBe('preah-sihanouk');
    expect(provinceFor('Kampong Chnang Province')).toBe('kampong-chhnang');
    expect(provinceFor('Kampot & Kep', 10.49, 104.32)).toBe('kep');
    expect(provinceFor('Kampot & Kep', 10.61, 104.18)).toBe('kampot');
  });

  it('matches map pins by exact name, containment and word overlap, never reusing a pin', () => {
    const pins = [{ name: 'Amanjaya Pancam Suites Hotel' }, { name: 'Canadia Bank Prek Leap Branch' }, { name: 'Le Moon Rooftop' }];
    const used = new Set<(typeof pins)[number]>();
    expect(findPin('Amanjaya Pancam Hotel', pins, used)?.name).toBe('Amanjaya Pancam Suites Hotel');
    expect(findPin('Eco Soap Bank', pins, used)).toBeUndefined(); // one shared word is not enough
    used.add(pins[2]);
    expect(findPin('Le Moon Rooftop', pins, used)).toBeUndefined();
  });

  it('normalises Facebook pages and URLs', () => {
    expect(normFacebook('https://www.facebook.com/RukkhaSkyBar/')).toBe('rukkhaskybar');
    expect(normFacebook('https://facebook.com/pg/amalaperiods?ref=x')).toBe('amalaperiods');
    expect(toUrl('amalaperiods.com')).toBe('https://amalaperiods.com/');
    expect(toUrl('')).toBeUndefined();
  });

  it('reads Airtable values in both string and object form', () => {
    expect(text([{ id: 'a', label: 'Phone' }, { id: 'b', label: 'Laptop' }])).toBe('Phone, Laptop');
    expect(list('Climate Change, Recycling')).toEqual(['Climate Change', 'Recycling']);
    expect(isPublished({ 'Publish?': 'checked' })).toBe(true);
    expect(isPublished({ 'Publish?': true })).toBe(true);
    expect(isPublished({})).toBe(false);
  });

  it('folds old topics into the new categories (Cambodia first)', () => {
    expect(topicCategory(['Waste Disposal / Landfills', 'Cambodia'])).toBe('cambodia-southeast-asia');
    expect(topicCategory(['Microplastics'])).toBe('plastic-pollution');
    expect(topicCategory(['PFAS'])).toBe('health-chemicals');
    expect(topicCategory(['slim'])).toBeUndefined();
  });

  it('groups old eco-actions and reuses existing ones for the same idea', () => {
    const dineIn = ECO_FIELDS.find((f) => f.field === 'Restaurants - Dine In')!;
    expect(dineIn.group('Free filtered water')).toBe('WATER');
    expect(dineIn.group('No plastic water bottles')).toBe('PLASTIC');
    expect(dineIn.group('No plastic straws')).toBe('DINING');
    expect(ECO_FIELDS.find((f) => f.field === 'Restaurants - Take Away')!.group('Wooden Cutlery')).toBe('TAKEAWAY');
    expect(ECO_FIELDS.find((f) => f.field === 'Hotel - Rooms')!.group('Refillable Soap/Shampoo')).toBe('ROOMS');
    expect(ECO_FIELDS.find((f) => f.field === 'Biz - Products')!.group('We reduce unnecessary packaging')).toBe('PRODUCTS');
    expect(ECO_ALIASES[ecoKey('We Recycle our Glass')]).toBe('recycle-glass');
    expect(ECO_FIELDS.some((f) => f.field === 'R/H Amenities')).toBe(false); // pools and spas are not eco-actions
  });
});

describe('decodeEntities', () => {
  it('turns HTML entities from the old data back into characters', () => {
    expect(decodeEntities('PTT Gas Station &amp; Café Amazon')).toBe('PTT Gas Station & Café Amazon');
    expect(decodeEntities('Tom&#39;s &quot;Refill&quot; &#x2014; shop')).toBe('Tom\'s "Refill" \u2014 shop');
    expect(text('A &amp;amp; B')).toBe('A &amp; B'); // decoded once only
  });
});

describe('sentenceCase', () => {
  it('lowercases title case but keeps abbreviations and names', () => {
    const { sentenceCase } = jest.requireActual('./import-old-site');
    expect(sentenceCase('Free Tap Water')).toBe('Free tap water');
    expect(sentenceCase('No AC in Public Areas')).toBe('No AC in public areas');
    expect(sentenceCase('NO straws')).toBe('No straws');
    expect(sentenceCase('Donate food waste to NGOs')).toBe('Donate food waste to NGOs');
    expect(sentenceCase('Cans/Cardboard given to Edjai')).toBe('Cans/cardboard given to Edjai');
    expect(sentenceCase('Low Energy Bulbs (public areas)')).toBe('Low energy bulbs (public areas)');
  });

  // Regression (2026-12-14): 9 PTT branches, two Khmer-named stations and a Siem Reap branch were merged into one listing each.
  it('keeps branches apart: text in brackets and Khmer letters count, and twins must share a province', () => {
    expect(nameKey('PTT Gas Station (Maeda)')).not.toBe(nameKey('PTT Gas Station (C7 Hanoi)'));
    expect(nameKey('ស្ថានីយតេលា អូឡាំពិក')).not.toBe(nameKey('ស្ថានីយ៍ប្រេង តេលាទួលគោក'));
    expect(nameKey('ស្ថានីយតេលា អូឡាំពិក')).not.toBe('');
    expect(nameKey('Bong Bonlai ')).toBe(nameKey('Bong Bonlai'));
    expect(nameKey('Farm To Table')).toBe(nameKey('Farm to Table'));
    expect(nameKey('Cafe (Demo)')).toBe(nameKey('Cafe'));

    const twins = new Map<string, Twin[]>([[nameKey("Friends n' Stuff"), [{ id: 'pp', province: 'phnom-penh' }]]]);
    expect(findTwin(twins, "Friends n' Stuff", 'Phnom Penh')?.id).toBe('pp');
    expect(findTwin(twins, "Friends n' Stuff", 'Siem Reap')).toBeUndefined();
    expect(findTwin(twins, "Friends n' Stuff", '')?.id).toBe('pp'); // no city: same name is enough
  });
});
