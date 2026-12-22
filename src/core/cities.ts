import { formatOffset, isValidZone, offsetMinutes } from './time.js';

export interface City {
  id: string;
  name: string;
  country: string;
  zone: string;
  lat: number;
  lon: number;
  /** Coordinates were guessed from the UTC offset, so sun data is withheld. */
  approximate?: boolean;
}

/** name | country | zone | lat | lon | aliases (upper-case aliases must match case) */
const RAW = `
New York|United States|America/New_York|40.71|-74.01|nyc,new york city,NY,JFK,EWR
Los Angeles|United States|America/Los_Angeles|34.05|-118.24|LA,LAX
San Francisco|United States|America/Los_Angeles|37.77|-122.42|SF,SFO,silicon valley,bay area
Seattle|United States|America/Los_Angeles|47.61|-122.33|SEA
San Diego|United States|America/Los_Angeles|32.72|-117.16|
Las Vegas|United States|America/Los_Angeles|36.17|-115.14|LAS
Chicago|United States|America/Chicago|41.88|-87.63|ORD
Houston|United States|America/Chicago|29.76|-95.37|IAH
Dallas|United States|America/Chicago|32.78|-96.8|DFW
Austin|United States|America/Chicago|30.27|-97.74|
Denver|United States|America/Denver|39.74|-104.99|DEN
Phoenix|United States|America/Phoenix|33.45|-112.07|PHX
Boston|United States|America/New_York|42.36|-71.06|BOS
Washington|United States|America/New_York|38.91|-77.04|washington dc,DC,IAD
Miami|United States|America/New_York|25.76|-80.19|MIA
Atlanta|United States|America/New_York|33.75|-84.39|ATL
Detroit|United States|America/Detroit|42.33|-83.05|DTW
Philadelphia|United States|America/New_York|39.95|-75.17|PHL
Anchorage|United States|America/Anchorage|61.22|-149.9|ANC
Honolulu|United States|Pacific/Honolulu|21.31|-157.86|HNL,hawaii
Toronto|Canada|America/Toronto|43.65|-79.38|YYZ
Montreal|Canada|America/Toronto|45.5|-73.57|YUL
Vancouver|Canada|America/Vancouver|49.28|-123.12|YVR
Calgary|Canada|America/Edmonton|51.05|-114.07|YYC
Halifax|Canada|America/Halifax|44.65|-63.58|YHZ
St. John's|Canada|America/St_Johns|47.56|-52.71|st johns
Mexico City|Mexico|America/Mexico_City|19.43|-99.13|MEX
Havana|Cuba|America/Havana|23.11|-82.37|
Panama City|Panama|America/Panama|8.98|-79.52|PTY
San Jose|Costa Rica|America/Costa_Rica|9.93|-84.08|
Kingston|Jamaica|America/Jamaica|17.97|-76.79|
Bogota|Colombia|America/Bogota|4.71|-74.07|bogotá,BOG
Lima|Peru|America/Lima|-12.05|-77.04|LIM
Quito|Ecuador|America/Guayaquil|-0.18|-78.47|
Caracas|Venezuela|America/Caracas|10.48|-66.9|
La Paz|Bolivia|America/La_Paz|-16.49|-68.12|
Santiago|Chile|America/Santiago|-33.45|-70.67|SCL
Buenos Aires|Argentina|America/Argentina/Buenos_Aires|-34.6|-58.38|EZE
Montevideo|Uruguay|America/Montevideo|-34.9|-56.16|
Sao Paulo|Brazil|America/Sao_Paulo|-23.55|-46.63|são paulo,GRU
Rio de Janeiro|Brazil|America/Sao_Paulo|-22.91|-43.17|rio,GIG
Reykjavik|Iceland|Atlantic/Reykjavik|64.15|-21.94|KEF
London|United Kingdom|Europe/London|51.51|-0.13|LHR,LGW,UK
Manchester|United Kingdom|Europe/London|53.48|-2.24|MAN
Edinburgh|United Kingdom|Europe/London|55.95|-3.19|EDI
Dublin|Ireland|Europe/Dublin|53.35|-6.26|DUB
Lisbon|Portugal|Europe/Lisbon|38.72|-9.14|LIS
Madrid|Spain|Europe/Madrid|40.42|-3.7|MAD
Barcelona|Spain|Europe/Madrid|41.39|2.17|BCN
Paris|France|Europe/Paris|48.86|2.35|CDG
Brussels|Belgium|Europe/Brussels|50.85|4.35|BRU
Amsterdam|Netherlands|Europe/Amsterdam|52.37|4.9|AMS
Luxembourg|Luxembourg|Europe/Luxembourg|49.61|6.13|
Zurich|Switzerland|Europe/Zurich|47.38|8.54|zürich,ZRH
Geneva|Switzerland|Europe/Zurich|46.2|6.14|GVA
Berlin|Germany|Europe/Berlin|52.52|13.4|BER
Munich|Germany|Europe/Berlin|48.14|11.58|münchen,MUC
Frankfurt|Germany|Europe/Berlin|50.11|8.68|FRA
Hamburg|Germany|Europe/Berlin|53.55|9.99|HAM
Rome|Italy|Europe/Rome|41.9|12.5|FCO
Milan|Italy|Europe/Rome|45.46|9.19|MXP
Vienna|Austria|Europe/Vienna|48.21|16.37|VIE
Prague|Czechia|Europe/Prague|50.08|14.44|PRG
Warsaw|Poland|Europe/Warsaw|52.23|21.01|WAW
Budapest|Hungary|Europe/Budapest|47.5|19.04|BUD
Copenhagen|Denmark|Europe/Copenhagen|55.68|12.57|CPH
Stockholm|Sweden|Europe/Stockholm|59.33|18.07|ARN
Oslo|Norway|Europe/Oslo|59.91|10.75|OSL
Tromso|Norway|Europe/Oslo|69.65|18.96|tromsø
Helsinki|Finland|Europe/Helsinki|60.17|24.94|HEL
Tallinn|Estonia|Europe/Tallinn|59.44|24.75|
Athens|Greece|Europe/Athens|37.98|23.73|ATH
Bucharest|Romania|Europe/Bucharest|44.43|26.1|OTP
Sofia|Bulgaria|Europe/Sofia|42.7|23.32|
Belgrade|Serbia|Europe/Belgrade|44.79|20.45|
Kyiv|Ukraine|Europe/Kyiv|50.45|30.52|kiev
Istanbul|Turkiye|Europe/Istanbul|41.01|28.98|turkey
Moscow|Russia|Europe/Moscow|55.76|37.62|SVO
Casablanca|Morocco|Africa/Casablanca|33.57|-7.59|CMN
Algiers|Algeria|Africa/Algiers|36.75|3.06|
Tunis|Tunisia|Africa/Tunis|36.81|10.18|
Cairo|Egypt|Africa/Cairo|30.04|31.24|CAI
Dakar|Senegal|Africa/Dakar|14.72|-17.47|
Accra|Ghana|Africa/Accra|5.6|-0.19|ACC
Lagos|Nigeria|Africa/Lagos|6.52|3.38|LOS
Kinshasa|DR Congo|Africa/Kinshasa|-4.44|15.27|
Addis Ababa|Ethiopia|Africa/Addis_Ababa|9.03|38.74|ADD
Nairobi|Kenya|Africa/Nairobi|-1.29|36.82|NBO
Kigali|Rwanda|Africa/Kigali|-1.94|30.06|
Johannesburg|South Africa|Africa/Johannesburg|-26.2|28.05|JNB
Cape Town|South Africa|Africa/Johannesburg|-33.92|18.42|CPT
Jerusalem|Israel|Asia/Jerusalem|31.77|35.21|
Tel Aviv|Israel|Asia/Jerusalem|32.09|34.78|TLV
Beirut|Lebanon|Asia/Beirut|33.89|35.5|
Amman|Jordan|Asia/Amman|31.95|35.93|
Riyadh|Saudi Arabia|Asia/Riyadh|24.71|46.68|RUH
Doha|Qatar|Asia/Qatar|25.29|51.53|DOH
Dubai|United Arab Emirates|Asia/Dubai|25.2|55.27|DXB,UAE
Abu Dhabi|United Arab Emirates|Asia/Dubai|24.45|54.38|AUH
Tehran|Iran|Asia/Tehran|35.69|51.39|
Baku|Azerbaijan|Asia/Baku|40.41|49.87|
Tbilisi|Georgia|Asia/Tbilisi|41.72|44.83|
Kabul|Afghanistan|Asia/Kabul|34.56|69.21|
Tashkent|Uzbekistan|Asia/Tashkent|41.3|69.24|
Almaty|Kazakhstan|Asia/Almaty|43.24|76.89|
Karachi|Pakistan|Asia/Karachi|24.86|67.01|KHI
Lahore|Pakistan|Asia/Karachi|31.55|74.34|LHE
Mumbai|India|Asia/Kolkata|19.08|72.88|bombay,BOM,india
Delhi|India|Asia/Kolkata|28.61|77.21|new delhi,DEL
Bengaluru|India|Asia/Kolkata|12.97|77.59|bangalore,BLR
Hyderabad|India|Asia/Kolkata|17.39|78.49|HYD
Chennai|India|Asia/Kolkata|13.08|80.27|MAA
Kolkata|India|Asia/Kolkata|22.57|88.36|calcutta,CCU
Pune|India|Asia/Kolkata|18.52|73.86|PNQ
Ahmedabad|India|Asia/Kolkata|23.02|72.57|AMD
Colombo|Sri Lanka|Asia/Colombo|6.93|79.86|CMB
Kathmandu|Nepal|Asia/Kathmandu|27.72|85.32|KTM,nepal
Dhaka|Bangladesh|Asia/Dhaka|23.81|90.41|DAC
Yangon|Myanmar|Asia/Yangon|16.87|96.2|
Bangkok|Thailand|Asia/Bangkok|13.76|100.5|BKK
Hanoi|Vietnam|Asia/Bangkok|21.03|105.85|HAN
Ho Chi Minh City|Vietnam|Asia/Ho_Chi_Minh|10.82|106.63|saigon,SGN
Kuala Lumpur|Malaysia|Asia/Kuala_Lumpur|3.14|101.69|KL,KUL
Singapore|Singapore|Asia/Singapore|1.35|103.82|SIN
Jakarta|Indonesia|Asia/Jakarta|-6.21|106.85|CGK
Bali|Indonesia|Asia/Makassar|-8.65|115.22|denpasar,DPS
Manila|Philippines|Asia/Manila|14.6|120.98|MNL
Hong Kong|Hong Kong|Asia/Hong_Kong|22.32|114.17|HKG,HK
Shanghai|China|Asia/Shanghai|31.23|121.47|PVG,china
Beijing|China|Asia/Shanghai|39.9|116.41|PEK
Shenzhen|China|Asia/Shanghai|22.54|114.06|SZX
Taipei|Taiwan|Asia/Taipei|25.03|121.57|TPE
Seoul|South Korea|Asia/Seoul|37.57|126.98|ICN,korea
Tokyo|Japan|Asia/Tokyo|35.68|139.69|NRT,HND,japan
Osaka|Japan|Asia/Tokyo|34.69|135.5|KIX
Ulaanbaatar|Mongolia|Asia/Ulaanbaatar|47.89|106.91|
Vladivostok|Russia|Asia/Vladivostok|43.12|131.89|
Perth|Australia|Australia/Perth|-31.95|115.86|PER
Darwin|Australia|Australia/Darwin|-12.46|130.84|
Adelaide|Australia|Australia/Adelaide|-34.93|138.6|ADL
Brisbane|Australia|Australia/Brisbane|-27.47|153.03|BNE
Sydney|Australia|Australia/Sydney|-33.87|151.21|SYD
Melbourne|Australia|Australia/Melbourne|-37.81|144.96|MEL
Lord Howe Island|Australia|Australia/Lord_Howe|-31.55|159.08|
Auckland|New Zealand|Pacific/Auckland|-36.85|174.76|AKL
Wellington|New Zealand|Pacific/Auckland|-41.29|174.78|WLG
Chatham Islands|New Zealand|Pacific/Chatham|-43.95|-176.56|
Suva|Fiji|Pacific/Fiji|-18.14|178.44|fiji
Apia|Samoa|Pacific/Apia|-13.83|-171.77|samoa
`;

const slug = (s: string) =>
  s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

interface Alias {
  text: string;
  exact: boolean;
  city: City;
}

export const CITIES: City[] = [];
const ALIASES: Alias[] = [];

for (const line of RAW.trim().split('\n')) {
  const [name, country, zone, lat, lon, aliases] = line.split('|') as [string, string, string, string, string, string];
  const city: City = { id: slug(name), name, country, zone, lat: Number(lat), lon: Number(lon) };
  CITIES.push(city);
  ALIASES.push({ text: name.toLowerCase(), exact: false, city });
  for (const a of aliases.split(',').filter(Boolean)) ALIASES.push({ text: a, exact: a === a.toUpperCase(), city });
}

export const cityById = (id: string): City | undefined => CITIES.find((c) => c.id === id);

/** Older names that some browsers still report for the current zone. */
const ZONE_RENAMES: Record<string, string> = {
  'Asia/Calcutta': 'Asia/Kolkata',
  'Asia/Katmandu': 'Asia/Kathmandu',
  'Asia/Rangoon': 'Asia/Yangon',
  'Asia/Saigon': 'Asia/Ho_Chi_Minh',
  'Europe/Kiev': 'Europe/Kyiv',
  'America/Buenos_Aires': 'America/Argentina/Buenos_Aires',
  'US/Eastern': 'America/New_York',
  'US/Central': 'America/Chicago',
  'US/Mountain': 'America/Denver',
  'US/Pacific': 'America/Los_Angeles',
};

/** A city standing in for the device's time zone, used until someone sets their own. */
export function cityForZone(reported: string, now = Date.now()): City {
  const zone = ZONE_RENAMES[reported] ?? reported;
  const known = CITIES.find((c) => c.zone === zone);
  if (known) return known;
  const safe = isValidZone(zone) ? zone : 'UTC';
  const offset = offsetMinutes(now, safe);
  const name = safe.split('/').at(-1)!.replaceAll('_', ' ');
  return {
    id: `zone-${slug(safe)}`,
    name,
    country: formatOffset(offset),
    zone: safe,
    lat: 0,
    lon: Math.max(-180, Math.min(180, offset / 4)),
    approximate: true,
  };
}

const fold = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

/** Ranked offline search over names, countries, aliases, airport codes and zone ids. */
export function searchCities(query: string, limit = 8): City[] {
  const q = fold(query.trim());
  if (!q) return [];
  const ranked = new Map<City, number>();
  const rank = (city: City, score: number) => ranked.set(city, Math.min(score, ranked.get(city) ?? 99));
  for (const a of ALIASES) {
    const text = fold(a.text);
    if (text === q) rank(a.city, 0);
    else if (text.startsWith(q)) rank(a.city, 1);
    else if (text.includes(` ${q}`)) rank(a.city, 2);
  }
  for (const city of CITIES) {
    if (fold(city.country).startsWith(q)) rank(city, 3);
    else if (city.zone.toLowerCase().includes(q.replaceAll(' ', '_'))) rank(city, 4);
  }
  return [...ranked].sort((a, b) => a[1] - b[1]).slice(0, limit).map(([city]) => city);
}

export interface PlaceMatch {
  city: City;
  index: number;
  length: number;
  /** Set when the text used an abbreviation such as "IST". */
  abbreviation?: string;
}

/** Abbreviations are ambiguous worldwide, so each maps to its most common meaning. */
const ABBREVIATIONS: Record<string, string> = {
  IST: 'mumbai', EST: 'new-york', EDT: 'new-york', ET: 'new-york', CST: 'chicago', CDT: 'chicago', CT: 'chicago',
  MST: 'denver', MDT: 'denver', PST: 'los-angeles', PDT: 'los-angeles', PT: 'los-angeles', BST: 'london',
  CET: 'berlin', CEST: 'berlin', EET: 'athens', EEST: 'athens', WET: 'lisbon', MSK: 'moscow', GST: 'dubai',
  PKT: 'karachi', ICT: 'bangkok', WIB: 'jakarta', SGT: 'singapore', HKT: 'hong-kong', JST: 'tokyo', KST: 'seoul',
  AWST: 'perth', AEST: 'sydney', AEDT: 'sydney', NZST: 'auckland', NZDT: 'auckland', SAST: 'johannesburg',
  WAT: 'lagos', EAT: 'nairobi', BRT: 'sao-paulo', ART: 'buenos-aires',
};
const UTC_CITY: City = { id: 'utc', name: 'UTC', country: 'Universal time', zone: 'UTC', lat: 0, lon: 0, approximate: true };

const isWord = (ch: string | undefined) => ch !== undefined && /[\p{L}\p{N}]/u.test(ch);

/** Finds every place mentioned in free text, longest names first, in reading order. */
export function findPlaces(text: string): PlaceMatch[] {
  const lower = text.toLowerCase();
  const taken: PlaceMatch[] = [];
  const claim = (needle: string, haystack: string, city: City, abbreviation?: string) => {
    for (let i = haystack.indexOf(needle); i !== -1; i = haystack.indexOf(needle, i + 1)) {
      const end = i + needle.length;
      if (isWord(haystack[i - 1]) || isWord(haystack[end])) continue;
      if (taken.some((t) => i < t.index + t.length && end > t.index)) continue;
      taken.push({ city, index: i, length: needle.length, abbreviation });
    }
  };
  for (const a of [...ALIASES].sort((x, y) => y.text.length - x.text.length)) {
    claim(a.exact ? a.text : a.text.toLowerCase(), a.exact ? text : lower, a.city);
  }
  for (const [abbr, id] of Object.entries(ABBREVIATIONS)) claim(abbr, text, cityById(id)!, abbr);
  for (const abbr of ['UTC', 'GMT']) claim(abbr, text, UTC_CITY, abbr);
  return taken.sort((a, b) => a.index - b.index);
}
