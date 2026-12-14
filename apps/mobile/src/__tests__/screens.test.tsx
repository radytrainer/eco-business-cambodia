// jest.mock calls below are hoisted above these imports by Jest.
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import * as React from 'react';
import type { CalculatorDto } from '@eco/shared-types';
import Search from '@/app/search';
import { CalculatorPanel } from '@/components/calculator-panel';
import { I18nProvider } from '@/lib/i18n';

jest.mock('expo-secure-store', () => ({ getItemAsync: jest.fn(async () => null), setItemAsync: jest.fn(async () => undefined) }));

// Search screen: route params and the API are replaced, so the test checks what the screen asks the API for.
const mockSearch = jest.fn(async (_q: Record<string, unknown>) => ({ items: [], meta: { page: 1, pageSize: 20, total: 0, totalPages: 0 } }));
jest.mock('@/lib/api', () => ({
  api: {
    businesses: { search: (q: Record<string, unknown>) => mockSearch(q) },
    taxonomy: {
      categories: async () => [
        { id: 'c1', slug: 'sustainable-restaurants-cafes', nameEn: 'Cafés', nameKm: 'កាហ្វេ', group: 'FOOD_DRINK' },
        { id: 'c2', slug: 'sustainable-accommodation', nameEn: 'Hotels', nameKm: 'សណ្ឋាគារ', group: 'ACCOMMODATION' },
        { id: 'c3', slug: 'repair-shops', nameEn: 'Repair shops', nameKm: 'ជួសជុល', group: 'ECO_BUSINESS' },
      ],
    },
  },
}));
jest.mock('expo-router', () => ({
  Stack: { Screen: () => null },
  useLocalSearchParams: () => ({ group: 'food-drink' }),
}));
jest.mock('@/lib/location', () => ({ useNearMe: () => ({ coords: null, locating: false, toggle: jest.fn() }) }));


const wrap = (ui: React.ReactElement) => (
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } }) /* no cache-cleanup timer: lets Jest exit */}>
    <I18nProvider>{ui}</I18nProvider>
  </QueryClientProvider>
);

const coffee: CalculatorDto = {
  id: 'x', slug: 'coffee-shop-cups', audience: 'BUSINESS', name: 'Coffee Shop Cup Calculator', description: '', methodology: '',
  coefficientVersion: 1, coefficients: {}, sources: [],
};

describe('business calculator screen', () => {
  it('shows the old website figures by default, and recalculates as the owner types', async () => {
    await render(wrap(<CalculatorPanel calc={coffee} />));
    // Old-site defaults: 25 cups a day, 60 % inside, $0.12 a cup, $2 a reusable cup.
    expect(screen.getAllByText(/^\$641\.00/).length).toBeGreaterThan(0); // first year
    expect(screen.getAllByText(/^\$657\.00/).length).toBeGreaterThan(0); // every year after

    // The owner's own test case: 50 cups, 70 %, $0.15, $2.50 → first year $1,871.25, later years $1,916.25.
    await act(async () => {
      fireEvent.changeText(screen.getByLabelText(/Plastic cups you use each day/), '50');
      fireEvent.changeText(screen.getByLabelText(/Customers who drink inside/), '70');
      fireEvent.changeText(screen.getByLabelText(/What you pay for each plastic cup/), '0.15');
      fireEvent.changeText(screen.getByLabelText(/Cost of a reusable cup/), '2.50');
    });
    expect(screen.getAllByText(/^\$1,871\.25/).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/^\$1,916\.25/).length).toBeGreaterThan(0);
  });
});

describe('search screen', () => {
  beforeEach(() => mockSearch.mockClear());

  it('opens on the group from the link, and switching group changes the search and the category chips', async () => {
    await render(wrap(<Search />));
    await waitFor(() => expect(mockSearch).toHaveBeenCalled());
    expect(mockSearch.mock.calls.at(-1)![0]).toMatchObject({ group: 'food-drink' });
    expect(screen.getByRole('button', { name: 'Food & Drink' }).props.accessibilityState).toMatchObject({ selected: true });
    await waitFor(() => expect(screen.getByRole('button', { name: 'Cafés' })).toBeTruthy());
    expect(screen.queryByRole('button', { name: 'Hotels' })).toBeNull();

    await act(async () => { fireEvent.press(screen.getByRole('button', { name: 'Accommodation' })); });
    await waitFor(() => expect(mockSearch.mock.calls.at(-1)![0]).toMatchObject({ group: 'accommodation' }));
    expect(screen.getByRole('button', { name: 'Hotels' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Cafés' })).toBeNull();

    // "All" clears the group: every category is offered again.
    await act(async () => { fireEvent.press(screen.getByRole('button', { name: 'All' })); });
    await waitFor(() => expect(mockSearch.mock.calls.at(-1)![0].group).toBeUndefined());
    expect(screen.getByRole('button', { name: 'Repair shops' })).toBeTruthy();
  });
});
