import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react-native';
import * as React from 'react';
import { Linking } from 'react-native';
import { PartnerLogos } from '@/components/PartnerLogos';
import { I18nProvider } from '@/lib/i18n';

jest.mock('expo-secure-store', () => ({ getItemAsync: jest.fn(async () => null), setItemAsync: jest.fn(async () => undefined) }));
jest.mock('@/lib/api', () => {
  const p = (id: string, name: string, url: string | null, roleEn: string | null) => ({ id, name, url, roleEn, roleKm: null, logoUrl: '/' + id + '.png' });
  return {
    siteAsset: (x: string) => 'https://example.org' + x,
    api: { settings: { public: async () => ({
      attributionLogos: [p('o', 'Eco-Business Cambodia — original platform by Only One Planet', 'https://example.org/', 'Original platform')],
      partners: [p('a', 'Partner A', null, 'Development partner')],
      supporters: [p('s', 'Supporter S', null, null)],
    }) } },
  };
});

it('shows the original owner first with the full credit, then partners and supporters', async () => {
  const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
  await render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } })}>
      <I18nProvider><PartnerLogos /></I18nProvider>
    </QueryClientProvider>,
  );
  expect(await screen.findByText('Eco-Business Cambodia')).toBeTruthy();
  expect(screen.getAllByText(/^(Eco-Business Cambodia|Partner A|Supporter S)$/).map((n) => n.props.children)).toEqual(['Eco-Business Cambodia', 'Partner A', 'Supporter S']);
  await fireEvent.press(screen.getByLabelText('Eco-Business Cambodia — original platform by Only One Planet, Original platform'));
  expect(open).toHaveBeenCalledWith('https://example.org/');
});
