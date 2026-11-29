// A hand-picked list of well-known dark-sky observing sites, mostly
// International Dark Sky Places and long-running star-party sites.
// Coordinates are approximate (good to a few km) and Bortle classes are rough
// typical values. `cds` is the site's Clear Sky Chart code on cleardarksky.com,
// where one exists; the chart image lives at /c/<code>csk.gif.

export interface DarkSite {
  name: string;
  region: string;
  lat: number;
  lon: number;
  bortle: number;
  cds?: string;
}

export const DARK_SITES: DarkSite[] = [
  // United States
  { name: 'Cherry Springs State Park', region: 'Pennsylvania', lat: 41.663, lon: -77.823, bortle: 2, cds: 'ChrSprPkPA' },
  { name: 'Spruce Knob', region: 'West Virginia', lat: 38.70, lon: -79.53, bortle: 2 },
  { name: 'Green Bank Observatory', region: 'West Virginia', lat: 38.43, lon: -79.84, bortle: 2 },
  { name: 'Big Meadows, Shenandoah NP', region: 'Virginia', lat: 38.53, lon: -78.44, bortle: 3, cds: 'BgMdwsVA' },
  { name: 'Acadia National Park', region: 'Maine', lat: 44.35, lon: -68.22, bortle: 3 },
  { name: 'Adirondack Park (central)', region: 'New York', lat: 44.10, lon: -74.30, bortle: 2 },
  { name: 'Headlands International Dark Sky Park', region: 'Michigan', lat: 45.78, lon: -84.78, bortle: 3, cds: 'HDSKPMI' },
  { name: 'Pickett CCC Memorial State Park', region: 'Tennessee', lat: 36.55, lon: -84.80, bortle: 2 },
  { name: 'Stephen C. Foster State Park', region: 'Georgia', lat: 30.83, lon: -82.36, bortle: 2 },
  { name: 'Kissimmee Prairie Preserve', region: 'Florida', lat: 27.58, lon: -81.04, bortle: 2 },
  { name: 'Voyageurs National Park', region: 'Minnesota', lat: 48.48, lon: -92.83, bortle: 1 },
  { name: 'Badlands National Park', region: 'South Dakota', lat: 43.86, lon: -102.34, bortle: 1 },
  { name: 'Theodore Roosevelt National Park', region: 'North Dakota', lat: 46.98, lon: -103.54, bortle: 1 },
  { name: 'Black Mesa State Park (Okie-Tex)', region: 'Oklahoma', lat: 36.85, lon: -102.88, bortle: 1 },
  { name: 'Copper Breaks State Park', region: 'Texas', lat: 34.11, lon: -99.75, bortle: 2 },
  { name: 'Enchanted Rock', region: 'Texas', lat: 30.50, lon: -98.82, bortle: 3 },
  { name: 'Big Bend National Park', region: 'Texas', lat: 29.25, lon: -103.25, bortle: 1 },
  { name: 'Big Bend Ranch State Park', region: 'Texas', lat: 29.47, lon: -103.93, bortle: 1, cds: 'BgBndRSPTX' },
  { name: 'McDonald Observatory', region: 'Texas', lat: 30.68, lon: -104.02, bortle: 1 },
  { name: 'Great Sand Dunes National Park', region: 'Colorado', lat: 37.79, lon: -105.59, bortle: 1 },
  { name: 'Westcliffe & Silver Cliff', region: 'Colorado', lat: 38.13, lon: -105.47, bortle: 2 },
  { name: 'Black Canyon of the Gunnison', region: 'Colorado', lat: 38.57, lon: -107.72, bortle: 1 },
  { name: 'Chaco Culture National Historical Park', region: 'New Mexico', lat: 36.06, lon: -107.96, bortle: 1, cds: 'ChacoNPN' },
  { name: 'Cosmic Campground', region: 'New Mexico', lat: 33.48, lon: -108.92, bortle: 1, cds: 'CsmcCmpNM' },
  { name: 'Grand Canyon South Rim', region: 'Arizona', lat: 36.06, lon: -112.11, bortle: 2, cds: 'GrndCynSPAZ' },
  { name: 'Kitt Peak', region: 'Arizona', lat: 31.96, lon: -111.60, bortle: 2, cds: 'KittAZ' },
  { name: 'Bryce Canyon National Park', region: 'Utah', lat: 37.62, lon: -112.17, bortle: 1, cds: 'BrycCNPUT' },
  { name: 'Capitol Reef National Park', region: 'Utah', lat: 38.29, lon: -111.26, bortle: 1, cds: 'CptRfNPUT' },
  { name: 'Natural Bridges National Monument', region: 'Utah', lat: 37.60, lon: -110.00, bortle: 1, cds: 'NtrlBgNMUT' },
  { name: 'Panorama Point, Arches NP', region: 'Utah', lat: 38.72, lon: -109.57, bortle: 2, cds: 'PnrmPtUT' },
  { name: 'Great Basin National Park', region: 'Nevada', lat: 39.00, lon: -114.22, bortle: 1 },
  { name: 'Craters of the Moon', region: 'Idaho', lat: 43.42, lon: -113.52, bortle: 1 },
  { name: 'Central Idaho Dark Sky Reserve (Stanley)', region: 'Idaho', lat: 44.22, lon: -114.94, bortle: 1 },
  { name: 'Yellowstone National Park', region: 'Wyoming', lat: 44.60, lon: -110.50, bortle: 1 },
  { name: 'Glacier National Park', region: 'Montana', lat: 48.70, lon: -113.72, bortle: 1 },
  { name: 'Goldendale Observatory', region: 'Washington', lat: 45.84, lon: -120.82, bortle: 3 },
  { name: 'Oregon Star Party site', region: 'Oregon', lat: 44.29, lon: -120.14, bortle: 1 },
  { name: 'Lassen Volcanic National Park', region: 'California', lat: 40.49, lon: -121.42, bortle: 2, cds: 'Lassen_National_Park' },
  { name: 'Henry W. Coe State Park', region: 'California', lat: 37.19, lon: -121.55, bortle: 3, cds: 'HenryCoe_CA' },
  { name: 'Fremont Peak State Park', region: 'California', lat: 36.76, lon: -121.50, bortle: 3, cds: 'Fremont_CA' },
  { name: 'Pinnacles National Park', region: 'California', lat: 36.49, lon: -121.18, bortle: 3 },
  { name: 'Mount Pinos', region: 'California', lat: 34.81, lon: -119.14, bortle: 3 },
  { name: 'Death Valley National Park', region: 'California', lat: 36.46, lon: -116.87, bortle: 1 },
  { name: 'Mojave National Preserve', region: 'California', lat: 35.14, lon: -115.51, bortle: 1 },
  { name: 'Cottonwood Spring, Joshua Tree NP', region: 'California', lat: 33.74, lon: -115.81, bortle: 2, cds: 'CottCampCA' },
  { name: 'Borrego Springs (Anza-Borrego)', region: 'California', lat: 33.256, lon: -116.375, bortle: 2, cds: 'BrrgSpCA' },
  { name: 'Mount Laguna', region: 'California', lat: 32.87, lon: -116.42, bortle: 3 },
  { name: 'Mauna Kea Visitor Station', region: 'Hawaii', lat: 19.76, lon: -155.46, bortle: 1 },
  // Canada
  { name: 'Jasper National Park', region: 'Alberta', lat: 52.87, lon: -118.08, bortle: 1, cds: 'JsprAB' },
  { name: 'Cypress Hills Dark-Sky Preserve', region: 'Alberta', lat: 49.66, lon: -110.27, bortle: 1, cds: 'CHICOAB' },
  { name: 'Grasslands National Park', region: 'Saskatchewan', lat: 49.18, lon: -107.43, bortle: 1 },
  { name: 'Torrance Barrens Dark-Sky Preserve', region: 'Ontario', lat: 44.94, lon: -79.52, bortle: 2 },
  { name: 'Bruce Peninsula National Park', region: 'Ontario', lat: 45.23, lon: -81.53, bortle: 2 },
  { name: "Gordon's Park, Manitoulin Island", region: 'Ontario', lat: 45.69, lon: -81.84, bortle: 1 },
  { name: 'Mont-Mégantic Dark Sky Reserve', region: 'Québec', lat: 45.455, lon: -71.15, bortle: 2 },
  { name: 'Kejimkujik National Park', region: 'Nova Scotia', lat: 44.39, lon: -65.22, bortle: 2, cds: 'KjmkjkNS' },
  // Elsewhere
  { name: 'Kerry Dark Sky Reserve', region: 'Ireland', lat: 51.90, lon: -10.20, bortle: 2 },
  { name: 'Galloway Forest Park', region: 'Scotland', lat: 55.10, lon: -4.45, bortle: 2 },
  { name: 'Kielder Water & Forest Park', region: 'England', lat: 55.23, lon: -2.58, bortle: 2 },
  { name: 'Exmoor National Park', region: 'England', lat: 51.15, lon: -3.65, bortle: 3 },
  { name: 'Bannau Brycheiniog (Brecon Beacons)', region: 'Wales', lat: 51.88, lon: -3.44, bortle: 3 },
  { name: 'Pic du Midi Dark Sky Reserve', region: 'France', lat: 42.94, lon: 0.14, bortle: 2 },
  { name: 'Westhavelland Nature Park', region: 'Germany', lat: 52.70, lon: 12.30, bortle: 3 },
  { name: 'Hortobágy National Park', region: 'Hungary', lat: 47.58, lon: 21.15, bortle: 2 },
  { name: 'Alqueva Dark Sky Reserve', region: 'Portugal', lat: 38.38, lon: -7.40, bortle: 2 },
  { name: 'Roque de los Muchachos, La Palma', region: 'Canary Islands', lat: 28.76, lon: -17.89, bortle: 1 },
  { name: 'Teide National Park, Tenerife', region: 'Canary Islands', lat: 28.27, lon: -16.64, bortle: 1 },
  { name: 'NamibRand Nature Reserve', region: 'Namibia', lat: -25.0, lon: 16.0, bortle: 1 },
  { name: 'San Pedro de Atacama', region: 'Chile', lat: -22.91, lon: -68.20, bortle: 1 },
  { name: 'Elqui Valley', region: 'Chile', lat: -30.03, lon: -70.70, bortle: 2 },
  { name: 'Aoraki Mackenzie Dark Sky Reserve', region: 'New Zealand', lat: -44.00, lon: 170.48, bortle: 1 },
  { name: 'Warrumbungle National Park', region: 'Australia', lat: -31.27, lon: 149.00, bortle: 1 },
  { name: 'Iriomote-Ishigaki National Park', region: 'Japan', lat: 24.33, lon: 124.00, bortle: 2 },
  { name: 'Yeongyang Firefly Eco Park', region: 'South Korea', lat: 36.68, lon: 129.15, bortle: 2 },
];

/** Great-circle distance in km. */
export function distanceKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const rad = Math.PI / 180;
  const dLat = (lat2 - lat1) * rad;
  const dLon = (lon2 - lon1) * rad;
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(dLon / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.min(1, Math.sqrt(a)));
}

export function cdsChartUrl(code: string): string {
  return `https://www.cleardarksky.com/c/${code}key.html`;
}

export function cdsImageUrl(code: string): string {
  return `https://www.cleardarksky.com/c/${code}csk.gif`;
}
