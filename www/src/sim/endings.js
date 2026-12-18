// The three endings, the score and the rank. Epilogues keep to docs/history.md.
import { CITIES } from './data.js';
import { govArmies, men, REFORMS, REFORM_IDS } from './rules.js';
import { dateFa, faNum, faDigits, joinFa, HOW_FA, monthsFa } from './text.js';

export const RANKS = [
  { min: 95, fa: 'امیرکبیر', text: 'چنان که تاریخ او را به یاد دارد.' },
  { min: 75, fa: 'امیر نظام', text: 'سپاهی ساختی که کار کرد.' },
  { min: 55, fa: 'صدراعظم کاردان', text: 'کار را با کمترین هزینه پیش بردی.' },
  { min: 35, fa: 'وزیر کوشا', text: 'به سختی، اما رسیدی.' },
  { min: -999, fa: 'میرزای تازه‌کار', text: 'پیروز شدی؛ دفعه بعد زودتر و کم‌خون‌تر.' },
];

export function scoreOf(s) {
  const months = s.turn;
  const speed = Math.max(0, s.maxTurns - months) * 2.5;
  const trust = s.trust * 0.3;
  const treasury = Math.min(10, Math.max(0, s.gold) / 100);
  const reforms = REFORM_IDS.filter(id => s.reforms[id]).length * 6;
  const bloodless = s.stats.bloodless * 3;
  const total = Math.round(speed + trust + treasury + reforms + bloodless);
  return { total, parts: { speed: Math.round(speed), trust: Math.round(trust), treasury: Math.round(treasury), reforms, bloodless } };
}

function builtSummary(s) {
  let bazaar = 0, granary = 0, barracks = 0, farm = 0;
  for (const c of CITIES) {
    const st = s.cities[c.id];
    if (st.owner !== 'gov') continue;
    bazaar += st.b.bazaar; granary += st.b.granary; barracks += st.b.barracks; farm += st.b.farm;
  }
  const roads = Object.values(s.roads).filter(r => r.improved).length;
  return { bazaar, granary, barracks, farm, roads };
}

export function victory(s) {
  const sc = scoreOf(s), rank = RANKS.find(r => sc.total >= r.min);
  const how = s.stats.mashhadHow || 'surrender';
  const soldiers = govArmies(s).reduce((t, a) => t + men(a), 0), guns = govArmies(s).reduce((t, a) => t + a.art, 0);
  const b = builtSummary(s);
  const done = REFORM_IDS.filter(id => s.reforms[id]).map(id => REFORMS[id].fa);
  const diff = s.turn - 18;
  const vsHistory = diff < 0 ? `${monthsFa(-diff)} زودتر از تاریخ` : diff > 0 ? `${monthsFa(diff)} دیرتر از تاریخ` : 'درست در همان ماه تاریخ';
  const epilogue = [
    `مشهد در ${dateFa(s.date)} ${HOW_FA[how]} گشوده شد، ${monthsFa(s.turn)} پس از صدارت تو؛ ${vsHistory}. در تاریخ، شهر در فروردین ۱۲۲۹ از درون گشوده شد، به دست یاران خود سالار.`,
    `سپاهی که ساختی از هم نمی‌پاشد: ${faNum(soldiers)} سرباز${guns ? ` و ${faNum(guns)} توپ` : ''} در پادگان‌های خراسان می‌مانند و راه ترکمانان و مرز هرات را نگه می‌دارند. این سپاه برای روزهای سخت آینده آماده است.`,
    `آنچه ساختی می‌ماند: ${faNum(b.bazaar)} درجه بازار، ${faNum(b.farm)} درجه کشتزار، ${faNum(b.granary)} درجه انبار${b.roads ? ` و ${faNum(b.roads)} راه با کاروانسرا` : ''}. کاروان‌ها از تهران تا خراسان امن‌تر می‌روند.`,
    done.length ? `اصلاحات تو: ${joinFa(done)}. این‌ها پس از جنگ هم کار می‌کنند.` : 'هیچ اصلاحی آغاز نشد؛ کشور پیروز شد اما همان کشور کهنه ماند.',
    'در تاریخ، امیرکبیر در آبان ۱۲۳۰ برکنار شد و در دی همان سال در باغ فین کاشان کشته شد. آنچه ساخته بود ماند.',
  ];
  s.over = {
    result: 'victory', turn: s.turn, months: s.turn, how, date: { ...s.date },
    title: 'مشهد گشوده شد', rank: RANKS.indexOf(rank) + 1, rankFa: rank.fa, rankText: rank.text,
    score: sc.total, scoreParts: sc.parts, epilogue, fate: null,
  };
  return s.over;
}

export function dismissed(s) {
  s.over = {
    result: 'dismissed', turn: s.turn, months: s.turn, date: { ...s.date }, title: 'برکناری',
    epilogue: [
      `در ${dateFa(s.date)} اعتماد شاه به پایان رسید. بدگویان دربار، که مستمری‌شان را بریده بودی و شکست‌هایت را شمرده بودند، کار خود را کردند.`,
      'در تاریخ هم امیرکبیر با بدگویی درباریان و مهد علیا، مادر شاه، برکنار شد؛ اما در آبان ۱۲۳۰ و پس از آنکه خراسان آرام شده بود.',
      'این بار مشهد در دست سالار ماند. بازی را دوباره آغاز کن: نبردی که با شانس برابر آغاز شود و شهری که بی‌پادگان بماند، اعتماد را زودتر از هر چیز می‌خورد.',
    ],
  };
  return s.over;
}

export function timeout(s) {
  const hist = s.maxTurns === 36;
  s.over = {
    result: 'timeout', turn: s.turn, months: s.maxTurns, date: { ...s.date }, title: 'مهلت به سر رسید',
    epilogue: [
      hist ? 'آبان ۱۲۳۰ رسید و مشهد هنوز در دست سالار است. شاه، که سه سال صبر کرده بود، صدراعظم را برکنار کرد.'
           : `${dateFa(s.date)} رسید و مشهد هنوز در دست سالار است. شاه دیگر صبر نکرد و صدراعظم را برکنار کرد.`,
      'در تاریخ، مشهد در فروردین ۱۲۲۹ گشوده شده بود؛ هفده ماه پس از صدارت امیرکبیر.',
      `آنچه ساختی بی‌ثمر نیست: بازارها و انبارها و راه‌ها می‌مانند. اما جنگ را باید زودتر به خراسان برد. در دور بعد، از ماه ${faDigits(6)} سپاه را راهی شاهرود کن.`,
    ],
  };
  return s.over;
}
