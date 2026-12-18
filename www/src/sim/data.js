// Static game data: the board. Owned by the sim team; ids and shapes are a contract with view and ui.
// Numbers are tunable (balance), ids and field names are not.

// Solar Hijri months. The campaign starts in Aban 1227 (Oct/Nov 1848), just after Amir Kabir takes office.
export const MONTHS = ['فروردین','اردیبهشت','خرداد','تیر','مرداد','شهریور','مهر','آبان','آذر','دی','بهمن','اسفند'];
export const START = { y: 1227, m: 8 };          // m is 1-based
export const MAX_TURNS = 36;                     // Aban 1230 (Nov 1851): Amir Kabir's dismissal. The hard clock.
                                                 // («آرام» gives 48: state.maxTurns holds the clock of a campaign.)

// The three difficulties, for the new-game screen.
export const DIFFICULTIES = [
  { id:'easy',   fa:'آرام',   blurb:'سالار پشت دیوارهایش می‌ماند و دربار صبور است. ۴۸ ماه فرصت؛ برای ساختن و تماشا کردن.' },
  { id:'normal', fa:'متعادل', blurb:'سالار بیشتر دفاع می‌کند و تنها یک بار، با خبر از پیش، دست به حمله می‌زند. ۳۶ ماه فرصت.' },
  { id:'hard',   fa:'دشوار',  blurb:'سالار فعال است: به یاری شهرهای محاصره‌شده می‌آید و شهرهای بی‌پادگان را پس می‌گیرد. دربار بی‌صبر است.' },
];

// season of a 1-based month: 'spring' 1-3, 'summer' 4-6, 'autumn' 7-9, 'winter' 10-12
export const seasonOf = m => (m <= 3 ? 'spring' : m <= 6 ? 'summer' : m <= 9 ? 'autumn' : 'winter');
export const FARM_SEASON = { spring: 1, summer: 2, autumn: 1, winter: 0 };

// Cities are the nodes of the board. x grows east, z grows south (world units; the view may nudge a little).
// tier: 1 small town, 2 town, 3 great city. walls: 0..3. fertility scales farm output. trade scales bazaar output.
// owner at start: 'gov' | 'rebel' | 'khan'.  khan = a local tribal lord, starts as Salar's ally.
export const CITIES = [
  { id:'tehran',   fa:'تهران',        en:'Tehran',     x:-246, z:  38, tier:3, walls:3, fertility:1.0, trade:1.3, owner:'gov',  capital:true,
    note:'دارالخلافه؛ ارگ شاهی و بازار بزرگ' },
  { id:'semnan',   fa:'سمنان',        en:'Semnan',     x:-126, z:  45, tier:1, walls:1, fertility:0.7, trade:0.8, owner:'gov',
    note:'منزلگاه راه خراسان در حاشیه کویر' },
  { id:'damghan',  fa:'دامغان',       en:'Damghan',    x: -72, z:   2, tier:1, walls:1, fertility:0.9, trade:0.8, owner:'gov',
    note:'شهر کهن؛ پسته و قنات‌های پرآب' },
  { id:'shahrud',  fa:'شاهرود',       en:'Shahrud',    x: -30, z: -16, tier:2, walls:1, fertility:1.1, trade:1.0, owner:'gov',
    note:'دروازه خراسان؛ آخرین پایگاه مطمئن دولت' },
  { id:'astarabad',fa:'استرآباد',     en:'Astarabad',  x: -74, z: -52, tier:2, walls:1, fertility:1.5, trade:0.9, owner:'gov',
    note:'دشت پرغله گرگان؛ در تیررس ترکمانان' },
  { id:'jajarm',   fa:'جاجرم',        en:'Jajarm',     x:  54, z: -58, tier:1, walls:0, fertility:0.8, trade:0.6, owner:'khan', khan:'bojnurd',
    note:'قلعه‌ای کوچک بر راه شمالی' },
  { id:'bojnurd',  fa:'بجنورد',       en:'Bojnurd',    x: 110, z: -96, tier:2, walls:1, fertility:1.1, trade:0.8, owner:'khan', khan:'bojnurd',
    note:'نشیمن ایل شادلو؛ سواران کُرد' },
  { id:'quchan',   fa:'قوچان',        en:'Quchan',     x: 180, z: -68, tier:2, walls:2, fertility:1.2, trade:0.8, owner:'khan', khan:'quchan',
    note:'نشیمن ایل زعفرانلو' },
  { id:'sabzevar', fa:'سبزوار',       en:'Sabzevar',   x: 132, z:   0, tier:2, walls:1, fertility:0.9, trade:1.0, owner:'rebel',
    note:'نخستین شهر خراسان بر راه بزرگ' },
  { id:'nishapur', fa:'نیشابور',      en:'Nishapur',   x: 198, z:   0, tier:2, walls:2, fertility:1.3, trade:1.1, owner:'rebel',
    note:'دشت آباد و فیروزه؛ انبار خراسان' },
  { id:'mashhad',  fa:'مشهد',         en:'Mashhad',    x: 250, z: -10, tier:3, walls:2, fertility:1.1, trade:1.4, owner:'rebel', seat:true,
    note:'شهر مقدس؛ پایگاه سالار' },
  { id:'torshiz',  fa:'ترشیز',        en:'Torshiz',    x: 176, z:  72, tier:1, walls:1, fertility:0.9, trade:0.7, owner:'rebel',
    note:'کاشمر امروز؛ باغ‌ها و ابریشم' },
  { id:'torbat',   fa:'تربت حیدریه',  en:'Torbat',     x: 226, z:  64, tier:2, walls:1, fertility:1.0, trade:0.9, owner:'khan', khan:'torbat',
    note:'نشیمن ایل قرائی بر راه هرات' },
];

// Roads are the edges. cost = movement and supply cost of a plain road (an improved road always costs 1).
// kind: 'road' main post road, 'desert' long waterless stage, 'mountain' pass. len = turns of work to improve it.
export const ROADS = [
  { id:'tehran-semnan',     a:'tehran',   b:'semnan',    kind:'road',     cost:2, len:2 },
  { id:'semnan-damghan',    a:'semnan',   b:'damghan',   kind:'road',     cost:2, len:1 },
  { id:'damghan-shahrud',   a:'damghan',  b:'shahrud',   kind:'road',     cost:2, len:1 },
  { id:'shahrud-astarabad', a:'shahrud',  b:'astarabad', kind:'mountain', cost:3, len:2 },
  { id:'shahrud-jajarm',    a:'shahrud',  b:'jajarm',    kind:'road',     cost:2, len:2 },
  { id:'shahrud-sabzevar',  a:'shahrud',  b:'sabzevar',  kind:'desert',   cost:3, len:3 },
  { id:'jajarm-bojnurd',    a:'jajarm',   b:'bojnurd',   kind:'mountain', cost:2, len:1 },
  { id:'jajarm-sabzevar',   a:'jajarm',   b:'sabzevar',  kind:'road',     cost:2, len:2 },
  { id:'bojnurd-quchan',    a:'bojnurd',  b:'quchan',    kind:'road',     cost:2, len:1 },
  { id:'quchan-mashhad',    a:'quchan',   b:'mashhad',   kind:'road',     cost:2, len:2 },
  { id:'sabzevar-nishapur', a:'sabzevar', b:'nishapur',  kind:'road',     cost:2, len:1 },
  { id:'nishapur-mashhad',  a:'nishapur', b:'mashhad',   kind:'mountain', cost:2, len:1 },
  { id:'sabzevar-torshiz',  a:'sabzevar', b:'torshiz',   kind:'desert',   cost:3, len:2 },
  { id:'torshiz-torbat',    a:'torshiz',  b:'torbat',    kind:'road',     cost:2, len:1 },
  { id:'torbat-mashhad',    a:'torbat',   b:'mashhad',   kind:'road',     cost:2, len:2 },
  { id:'nishapur-torbat',   a:'nishapur', b:'torbat',    kind:'mountain', cost:3, len:2 },
];

// The four buildings. One job each. Levels 0..3 (a tier-1 town tops out at level 2).
export const BUILDINGS = {
  bazaar:   { fa:'بازار',      job:'درآمد خزانه',        cost:[300, 550, 900], turns:[1, 2, 2] },
  farm:     { fa:'کشتزار و قنات', job:'تولید غله',        cost:[200, 400, 700], turns:[1, 2, 2] },
  granary:  { fa:'انبار غله',   job:'نگهداری غله و رساندن آذوقه به سپاه', cost:[200, 400, 650], turns:[1, 1, 2] },
  barracks: { fa:'سربازخانه',   job:'گرفتن سرباز',        cost:[300, 600, 950], turns:[1, 2, 2] },
};

// Three kinds of troops.
export const UNITS = {
  inf: { fa:'سرباز پیاده', short:'پیاده', batch:500, cost:220, upkeep:0.04, grain:0.10, needs:1 },   // needs = barracks level
  cav: { fa:'سوار',        short:'سوار',  batch:300, cost:240, upkeep:0.07, grain:0.14, needs:2 },
  art: { fa:'توپ',         short:'توپ',   batch:2,   cost:300, upkeep:6,    grain:1.0,  needs:3 },
};

// stance at start: 'hostile' (Salar's ally), 'wavering' (waits to see who wins).
// History note: Sam Khan Ilkhani Za'faranlu's tribe supplied the government army (see docs/history.md), so
// Quchan wavers and is the cheapest to win. The Torbat khan is a game abstraction: history.md found no source
// for a Qara'i chief in this war, so he stays unnamed. Mashhad's walls are 2, not 3: Hamza Mirza and Yar Mohammad
// wrecked its walls and guns in late 1848 (history.md, S1).
export const KHANS = {
  bojnurd: { fa:'جعفرقلی‌خان شادلو', tribe:'ایل شادلو',    seat:'bojnurd', gift:600, stance:'hostile'  },
  quchan:  { fa:'سام‌خان ایلخانی',   tribe:'ایل زعفرانلو', seat:'quchan',  gift:400, stance:'wavering' },
  torbat:  { fa:'خان تربت',          tribe:'ایلات تربت',   seat:'torbat',  gift:500, stance:'wavering' },
};

export const cityById = Object.fromEntries(CITIES.map(c => [c.id, c]));
export const roadById = Object.fromEntries(ROADS.map(r => [r.id, r]));
export const roadsOf = id => ROADS.filter(r => r.a === id || r.b === id);
export const otherEnd = (r, id) => (r.a === id ? r.b : r.a);
export const roadBetween = (a, b) => ROADS.find(r => (r.a === a && r.b === b) || (r.a === b && r.b === a)) || null;

// Persian digits for every number the player sees.
export const faNum = n => String(typeof n === 'number' ? Math.round(n) : n).replace(/\d/g, d => '۰۱۲۳۴۵۶۷۸۹'[d]).replace(/\B(?=(\d{3})+(?!\d))/g, '٬');
export const faDigits = s => String(s).replace(/\d/g, d => '۰۱۲۳۴۵۶۷۸۹'[d]);
