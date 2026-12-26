/** What a place is, in at most eight words, for its card on the map. The same rule as below: a fact with a source, or plainly a joke. */
export const ZONE_LINES: Readonly<Record<string, string>> = {
  north_pole: 'South in every direction. Diplomats hate it.',
  lomonosov_ridge: 'Three claimants, one ridge, no comment.',

  murmansk: 'Runs on a war footing. Lunch included.',
  kara: 'Eight nuclear icebreakers. No small talk.',
  laptev: 'Huge, frozen, never invited to summits.',
  east_siberian: 'Four ships waited two weeks. Book early.',
  chukchi_ru: 'Neighbours met after eight years. Governments: busy.',
  nsr_west: 'Wanted: 80 million tonnes. Got: 40-odd.',
  nsr_east: 'Open forty days in 2026. Bring snacks.',

  alaska: 'Three icebreakers. One took the summer off.',
  beaufort_us: 'Sixty blocks for sale. Five sold.',
  bering_us: 'Tunnel to Russia announced. Shovel not included.',

  beaufort_ca: 'Drilling: banned. Thinking about drilling: funded.',
  canadian_archipelago: 'C$40 billion promised. Snow delays the invoice.',
  nwp_west: 'One ship got stuck, returned, did it twice.',
  nwp_east: 'New icebreakers due 2030. Ice asked to wait.',

  greenland_north: 'American base, 57,000 neighbours, one firm no.',
  greenland_south: 'A mine with a plan and no permit.',
  greenland_east: 'New American base coming. When? Good question.',

  svalbard: 'Treaty of 1920: open to all. All came.',
  barents_no: "Europe's gas, with a side of cod.",
  norwegian_sea: 'Rigs, herring, no Peace Prize for asking.',
  giuk_gap: 'Iceland is the I. Submarines bring the gap.',
  fram_strait: 'Icebergs leave daily. No customs form.',

  high_arctic_west: 'Winter ice tied its record low. Awkward.',
  high_arctic_east: 'Four research ships. Two followed, for research.',
};

/**
 * One dry line for each zone, the text behind "More orders". Every fact is one that docs/v3/GEOPOLITICS.md has a source for.
 * A line without a fact behind it is a plain joke that claims nothing about the real world.
 */
export const ZONE_FACTS: Readonly<Record<string, string>> = {
  north_pole: 'Every direction from here is south. Diplomats find this very limiting.',
  lomonosov_ridge: 'Russia, Denmark and Canada each say it is attached to them. The ridge has not commented.',

  murmansk: 'A new strategy asks the north to run its economy as if at war. The fishmonger was not consulted.',
  kara: 'Russia has eight nuclear icebreakers and more on order. None of them is called Humility.',
  laptev: 'Very large, very cold, very rarely the subject of a summit. It prefers it that way.',
  east_siberian: 'Four cargo ships drifted here for two weeks in 2026, waiting for an icebreaker. Book early.',
  chukchi_ru: 'Inuit of both shores met in 2026, the first time in eight years. Their governments are still busy.',
  nsr_west: 'The route is to carry 110 million tonnes a year by 2035. It was to carry 80 by 2024. It carries 40-odd.',
  nsr_east: 'Open for forty days in 2026. Plan your holiday accordingly.',

  alaska: 'America has three polar icebreakers. One spent the 2026 season being broken.',
  beaufort_us: 'Sixty blocks for sale, five sold. The big oil companies sent their regrets.',
  bering_us: 'A tunnel to Russia is always about to be announced.',

  beaufort_ca: 'Oil drilling is banned. There is now a budget for thinking about it.',
  canadian_archipelago: 'Over C$40 billion announced for the north. Delivery of the billions is weather permitting.',
  nwp_west: 'Twenty-two ships made it through in 2026. One of them came back to apologise for running aground.',
  nwp_east: "Canada's next two polar icebreakers are due in 2030 and 2032. The ice has been asked to wait.",

  greenland_north: 'Home of Pituffik Space Base. The neighbours are 57,000 people and one very firm no.',
  greenland_south: 'A rare-earth mine has a plan until 2050 and no permit to dig. The permit office is not in a hurry.',
  greenland_east: 'A new American base is due near here. When is a secret, also from the Americans.',

  svalbard: 'Norwegian since 1920, open for business to every member of the treaty. Two cables, one arrested ship.',
  barents_no: "Norway supplied 30% of the EU's gas in 2025. It is very sorry about your bill, and would like it paid.",
  norwegian_sea: 'The Peace Prize is picked by a committee, not the government. Please stop asking the government.',
  giuk_gap: 'Iceland is the I. It voted on Europe, and Europe is still thinking about how that felt.',
  fram_strait: "The Arctic's main exit. Icebergs use it without filling in a single form.",

  high_arctic_west: 'Winter ice tied its record low peak in 2026. The summer low did not, so guess which one gets quoted.',
  high_arctic_east: 'China sent four research ships north in 2026. The US Coast Guard followed two, for research.',
};
