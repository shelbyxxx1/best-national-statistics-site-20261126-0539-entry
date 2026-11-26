const bpsSeries = (entries) => entries.map(([year, value]) => ({ year, value, source: 'BPS' }));

export const POPULATION_SERIES = bpsSeries([[2020, 270.2], [2021, 272.3], [2022, 275.8], [2023, 278.7], [2024, 281.6]]);
export const GDP_GROWTH_SERIES = bpsSeries([[2020, -2.07], [2021, 3.70], [2022, 5.31], [2023, 5.05], [2024, 5.03]]);
export const INFLATION_SERIES = bpsSeries([[2020, 1.68], [2021, 1.87], [2022, 5.51], [2023, 2.61], [2024, 1.57]]);
export const UNEMPLOYMENT_SERIES = bpsSeries([[2020, 7.07], [2021, 6.49], [2022, 5.86], [2023, 5.32], [2024, 4.91]]);
export const POVERTY_SERIES = bpsSeries([[2021, 9.71], [2022, 9.57], [2023, 9.36], [2024, 8.57]]).map((point) => ({ ...point, period: point.year === 2024 ? 'September' : 'Annual comparison' }));

export const HEADLINE = {
  population: { value: 281.6, year: 2024, source: 'BPS', period: 'Mid-year', unit: 'million people' },
  populationGrowth: { value: 0.8, year: 2024, source: 'BPS', approximate: true, unit: '% per year' },
  density: { value: 148, year: 2023, source: 'World Bank', approximate: true, unit: 'people / km²' },
  gdp: { value: 22139, year: 2024, source: 'BPS', unit: 'Rp trillion' },
  gdpDollars: { value: 1.40, year: 2024, source: 'World Bank', unit: 'US$ trillion' },
  gdpPerCapita: { value: 4925, year: 2024, source: 'World Bank', unit: 'US$ per person' },
  gdpGrowth: { value: 5.03, year: 2024, source: 'BPS', unit: '%', period: 'Real, annual' },
  inflation: { value: 1.57, year: 2024, source: 'BPS', unit: '%', period: 'December, year-on-year' },
  unemployment: { value: 4.91, year: 2024, source: 'BPS', unit: '%', period: 'August' },
  unemployed: { value: 7.47, year: 2024, source: 'BPS', unit: 'million people', period: 'August' },
  poverty: { value: 8.57, year: 2024, source: 'BPS', unit: '%', period: 'September' },
  poorPeople: { value: 24.06, year: 2024, source: 'BPS', unit: 'million people', period: 'September' },
  povertyLine: { value: 595242, year: 2024, source: 'BPS', unit: 'Rp / person / month', period: 'September' },
  povertyMarch: { value: 9.03, year: 2024, source: 'BPS', unit: '%', period: 'March' },
  hdi: { value: 75.02, year: 2024, source: 'BPS', unit: 'index', trendStart: 2019, trendEnd: 2024 },
  children: { value: 24.6, year: 2024, source: 'World Bank', unit: '%', age: '0–14' },
  olderAdults: { value: 7.3, year: 2024, source: 'World Bank', unit: '%', age: '65+' },
  urban: { value: 58.8, year: 2024, source: 'World Bank', unit: '%' },
  provinceCount: { value: 38, year: 2024, source: 'BPS', unit: 'provinces' },
};

export const PROVINCES = [
  ['West Java', 50.3], ['East Java', 41.8], ['Central Java', 37.9], ['North Sumatra', 15.6], ['Banten', 12.4],
  ['Jakarta', 10.6], ['South Sulawesi', 9.2], ['Lampung', 9.0], ['South Sumatra', 8.8], ['Riau', 6.9],
].map(([name, population]) => ({ name, population, year: 2024, source: 'BPS projection', period: 'mid-2024, rounded' }));

export const PROVINCIAL_RANGES = {
  unemployment: { low: { name: 'Papua Pegunungan', value: 1.32 }, high: { name: 'West Java', value: 6.75 }, source: 'BPS', year: 2024, period: 'August' },
  poverty: { low: { name: 'Bali', value: 3.80 }, high: { name: 'Papua Pegunungan', value: 29.66 }, source: 'BPS', year: 2024 },
};
