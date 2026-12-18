// Decisions: triggered by the state of the game, never by dice. Each has two real options with stated effects.
// history: 'documented' = the situation happened (source in docs/history.md); 'abstraction' = game invention;
// 'mixed' = the situation is documented, the numbers or one option are game invention.
// Foreign mediation is NOT documented for this war, so it is not here.
import { roadsOf, otherEnd } from './data.js';
import { armiesAt, men, govArmies, grainCap, econ, KHORASAN } from './rules.js';
import { cname, faNum, goldFa } from './text.js';
import { khanSubmit, addTrust, chronicle, capture } from './world.js';
import { newArmy } from './state.js';

const EAST = new Set(['shahrud', ...KHORASAN]);
const govIn = (s, set, min = 1000) => govArmies(s).some(a => set.has(a.at) && men(a) >= min);
const fieldArmy = s => s.armies[s.ai.fieldId] || null;

export const DECISIONS = {
  arrears: {
    who: 'mostowfi', history: 'mixed', def: 'loan',
    source: 'بریدن مواجب و مستمری دیوانیان از کارهای امیرکبیر است (history.md، S3). وام بازرگانان ساخته بازی است.',
    title: 'مواجب ماه بعد',
    text: s => `ماه بعد ${goldFa(Math.max(0, -(s.gold + econ(s).goldNet)))} برای مواجب کم داریم، قربان.`,
    detail: s => `به حساب من، با این خرج، ماه بعد ${goldFa(Math.max(0, -(s.gold + econ(s).goldNet)))} کم می‌آوریم و مواجب سربازها عقب می‌افتد. سرباز بی‌مواجب می‌گریزد. دو راه هست.`,
    trigger: s => s.turn >= 2 && s.gold + econ(s).goldNet < 0,
    options: [
      { id: 'cut', label: 'نصف کردن مستمری درباریان', effects: () => ['+۲۵۰ تومان همین حالا', 'اعتماد شاه −۴'],
        apply: s => { s.gold += 250; addTrust(s, -4); } },
      { id: 'loan', label: 'وام از بازرگانان تهران', effects: () => ['+۳۵۰ تومان همین حالا', 'ده ماه، ماهی ۴۰ تومان قسط'],
        apply: s => { s.gold += 350; s.flags.loanLeft = 10; } },
    ],
  },
  snow: {
    who: 'sardar', history: 'documented', def: 'march',
    source: 'زمستان ۱۲۲۷ برف راه سپاه سلطان‌مراد میرزا را بست (history.md، S1 و S2).',
    title: 'برف در گردنه‌ها',
    text: () => 'برف راه‌های شرق را بسته است؛ قشلاق کنیم یا در برف برویم؟',
    detail: () => 'سپاهی که در برف راه برود سرما می‌خورد و نفر از دست می‌دهد. می‌توانیم تا بهار قشلاق کنیم یا با برف راه بپیماییم.',
    trigger: s => (s.date.m === 10 || s.date.m === 11) && govIn(s, EAST),
    options: [
      { id: 'camp', label: 'قشلاق تا بهار', effects: () => ['سپاه‌هایی که در محاصره نیستند تا فروردین حرکت نمی‌کنند', 'سرما کسی را نمی‌کشد'],
        apply: s => { s.flags.winterCamp = true; for (const a of govArmies(s)) if (!s.cities[a.at].siege) { a.dest = null; a.path = []; a.prog = 0; } } },
      { id: 'march', label: 'پیمودن راه در برف', effects: () => ['سپاه‌های در حرکت هر ماه زمستان ۱۰٪ از مردانشان را از سرما از دست می‌دهند'],
        apply: s => { s.flags.coldMarch = true; } },
    ],
  },
  samkhan: {
    who: 'anbardar', history: 'documented', def: 'thank',
    source: 'یاری سام‌خان ایلخانی زعفرانلو سپاه دولت را در زمستان زنده نگه داشت (history.md، S2). بها ساخته بازی است.',
    title: 'غله سام‌خان',
    text: () => 'سام‌خان قوچان غله به سپاه شاه می‌فروشد.',
    detail: () => 'فرستاده سام‌خان ایلخانی از قوچان آمده است. ایل زعفرانلو غله دارد و می‌خواهد به سپاه شاه بفروشد. این دوستی بعدها به کار بیعت او هم می‌آید.',
    trigger: s => s.turn >= 3 && s.khans.quchan.stance === 'wavering' && govIn(s, EAST),
    options: [
      { id: 'buy', label: 'خرید غله', cost: 150,
        effects: () => ['−۱۵۰ تومان', '+۵۰۰ خروار غله (تا گنجایش انبار)', 'پیشکش بیعت سام‌خان ۱۵۰ تومان کمتر می‌شود'],
        apply: s => { s.gold -= 150; s.grain = Math.min(grainCap(s), s.grain + 500); s.flags.giftCut_quchan = 150; } },
      { id: 'thank', label: 'سپاس، بی‌خرید', effects: () => ['چیزی عوض نمی‌شود'], apply: () => {} },
    ],
  },
  jafarqoli: {
    who: 'monshi', history: 'documented', def: 'refuse',
    source: 'جعفرقلی‌خان شادلو در بهمن ۱۲۲۷ (ژانویه ۱۸۴۹) سر فرود آورد و به تهران رفت (history.md، S1).',
    title: 'نامه جعفرقلی‌خان شادلو',
    text: () => 'خان بجنورد بیعت می‌کند، اگر از گذشته‌اش بگذریم.',
    detail: () => 'جعفرقلی‌خان شادلو، خان بجنورد، نامه نوشته است. می‌گوید اگر از گذشته‌اش بگذریم به تهران می‌آید و بیعت می‌کند. درباریان می‌گویند کسی که با سالار بود باید گوشمالی ببیند.',
    trigger: s => s.khans.bojnurd.stance === 'hostile' && (s.cities.sabzevar.owner === 'gov' || s.cities.jajarm.owner === 'gov' || s.turn >= 14 ||
      roadsOf('bojnurd').some(r => armiesAt(s, otherEnd(r, 'bojnurd'), 'gov').reduce((t, a) => t + men(a), 0) >= 2500)),
    options: [
      { id: 'accept', label: 'پذیرفتن بیعت', cost: 300,
        effects: () => ['−۳۰۰ تومان', 'بجنورد و جاجرم بی‌جنگ به دولت می‌پیوندند', 'سواران شادلو به خانه برمی‌گردند و به ما نمی‌پیوندند', 'اعتماد شاه −۲ (راهزنی که با سالار بود بخشیده می‌شود)'],
        apply: (s, ctx) => { s.gold -= 300; khanSubmit(s, ctx, 'bojnurd', 'event'); addTrust(s, -2); } },
      { id: 'refuse', label: 'نپذیرفتن؛ باید شکست بخورد', effects: () => ['اعتماد شاه +۲', 'بجنورد و جاجرم با سالار می‌مانند و باید محاصره شوند', 'سواران شادلو برای همیشه می‌شکنند: نیمی از سوارانش پراکنده می‌شوند و دیگر پیشکش نمی‌پذیرد'],
        apply: s => {
          addTrust(s, 2); s.flags.jafarRefused = s.turn;
          for (const a of armiesAt(s, 'bojnurd', 'khan')) { a.inf += Math.round(a.cav * 0.2); a.cav = Math.round(a.cav * 0.3); }
        } },
    ],
  },
  offer: {
    who: 'monshi', history: 'documented', def: 'skip',
    source: 'بهار ۱۸۴۹ به سالار ۹۵ هزار تومان و حکومت همدان و زنجان و قزوین پیشنهاد شد و او نپذیرفت (history.md، S1).',
    title: 'امان برای سالار؟',
    text: () => 'به سالار امان و حکومت چند ولایت پیشنهاد کنیم؟',
    detail: () => 'برخی می‌گویند به سالار امان بدهیم: پول و حکومت چند ولایت، به شرط تسلیم بی‌قید. در تاریخ چنین پیشنهادی رفت و سالار نپذیرفت. اما خود پیشنهاد به مردم مشهد نشان داد که جنگ را او برگزیده است.',
    trigger: s => s.cities.mashhad.owner === 'rebel' && s.cities.sabzevar.owner === 'gov' && (s.cities.nishapur.owner === 'gov' || s.turn >= 14),
    options: [
      { id: 'send', label: 'فرستادن پیشنهاد', cost: 100,
        effects: () => ['−۱۰۰ تومان خرج فرستادگان', 'سالار نمی‌پذیرد، چنان که در تاریخ نپذیرفت', 'هواداری شورش در مشهد −۱۰'],
        apply: s => { s.gold -= 100; s.cities.mashhad.support = Math.max(0, s.cities.mashhad.support - 10); } },
      { id: 'skip', label: 'نفرستادن', effects: () => ['اعتماد شاه +۲؛ درباریان جنگ‌طلب خشنودند'], apply: s => { addTrust(s, 2); } },
    ],
  },
  shrine: {
    who: 'monshi', history: 'documented', def: 'quiet',
    source: 'مهر ۱۲۲۸ (اکتبر ۱۸۴۹) سالار زر و سیم حرم را آب کرد، حدود ۲۲ هزار تومان، و علما را به بند کشید (history.md، S1 و S2).',
    title: 'زر حرم',
    text: () => 'سالار زر حرم را آب کرده و مردم مشهد خشمگین‌اند.',
    detail: () => 'خبر رسیده است که سالار برای مواجب سوارانش زر و سیم حرم امام رضا را آب کرده و چند تن از علما را به بند کشیده است. مردم مشهد خشمگین‌اند. با این زر سواران تازه هم می‌گیرد.',
    trigger: s => s.cities.mashhad.owner === 'rebel' && ((s.cities.mashhad.siege && s.cities.mashhad.siege.months >= 2) || (s.turn >= 12 && s.cities.mashhad.support <= 60)),
    options: [
      { id: 'letters', label: 'نامه به علما و بازاریان مشهد', cost: 120,
        effects: () => ['−۱۲۰ تومان', 'هواداری شورش در مشهد −۱۲', 'سالار ۳۰۰ سوار تازه می‌گیرد'],
        apply: s => { s.gold -= 120; s.cities.mashhad.support = Math.max(0, s.cities.mashhad.support - 12); salarPays(s); } },
      { id: 'quiet', label: 'سکوت؛ خبر خودش می‌رسد', effects: () => ['هواداری شورش در مشهد −۵', 'سالار ۳۰۰ سوار تازه می‌گیرد'],
        apply: s => { s.cities.mashhad.support = Math.max(0, s.cities.mashhad.support - 5); salarPays(s); } },
    ],
  },
  herat: {
    who: 'sardar', history: 'documented', def: 'refuse',
    source: 'هرات هزار مرد به سرکردگی جبار خان فرستاد و شاه چهار توپ و لقب ظهیرالدوله برای یارمحمد خان فرستاد (history.md، S1 و S2).',
    title: 'پیک یارمحمد خان هرات',
    text: () => 'حاکم هرات هزار مرد می‌فرستد و توپ و لقب می‌خواهد.',
    detail: () => 'یارمحمد خان، حاکم هرات، پیغام داده است: هزار مرد به یاری ما می‌فرستد و در برابر توپ و لقب می‌خواهد. دربار به هرات بدگمان است، اما هزار مرد در خراسان کم نیست.',
    trigger: s => s.turn >= 8 && s.cities.mashhad.owner === 'rebel' && ['nishapur', 'torshiz', 'torbat'].some(id => s.cities[id].owner === 'gov'),
    options: [
      { id: 'accept', label: 'پذیرفتن و فرستادن توپ',
        effects: s => ['−۳۰۰ تومان (پیشکش و لقب)', `۵۰۰ پیاده و ۵۰۰ سوار هراتی در ${cname(heratAt(s))}`, 'اعتماد شاه −۳ (دربار به هرات بدگمان است)'],
        cost: 300,
        apply: (s, ctx) => {
          s.gold -= 300;
          const at = heratAt(s);
          let host = armiesAt(s, at, 'gov')[0];
          if (host) { host.inf += 500; host.cav += 500; } else host = newArmy(s, { side: 'gov', name: 'یاران هرات', at, inf: 500, cav: 500 });
          addTrust(s, -3);
          if (ctx) ctx.steps.push({ k: 'recruited', city: at, army: host.id, u: 'cav', n: 500 });
        } },
      { id: 'refuse', label: 'نپذیرفتن', effects: () => ['اعتماد شاه +۱'], apply: s => { addTrust(s, 1); } },
    ],
  },
  insiders: {
    who: 'monshi', history: 'mixed', def: 'wait',
    source: 'مشهد در فروردین ۱۲۲۹ (مارس ۱۸۵۰) از درون گشوده شد: کریمداد خان هزاره، عباسقلی خان درگزی و اوراز خان توقتمش سرخس (history.md، S2). پاداش ساخته بازی است.',
    title: 'پیک از درون مشهد',
    text: () => 'یاران سالار در مشهد، در برابر پاداش، دروازه را می‌گشایند.',
    detail: () => 'پیکی پنهانی از مشهد رسیده است. کریمداد خان هزاره و اوراز خان سرخسی از سالار بریده‌اند و می‌گویند اگر پاداششان را بدهیم شبانه دروازه‌ای را می‌گشایند.',
    trigger: s => s.cities.mashhad.owner === 'rebel' && !!s.cities.mashhad.siege && s.cities.mashhad.support <= 60,
    options: [
      { id: 'pay', label: 'وعده پاداش', cost: 700, effects: () => ['−۷۰۰ تومان', 'پایان همین ماه دروازه از درون گشوده می‌شود، اگر محاصره برپا بماند'],
        apply: s => { s.gold -= 700; s.flags.insiders = s.turn; } },
      { id: 'wait', label: 'ادامه محاصره، بی‌پاداش', effects: () => ['هواداری شورش در مشهد −۳ (خبر سستی سالار پخش می‌شود)'],
        apply: s => { s.cities.mashhad.support = Math.max(0, s.cities.mashhad.support - 3); } },
    ],
  },
  salar_fate: {
    who: 'monshi', history: 'documented', def: 'execute', final: true,
    source: 'سالار و پسرش امیر اسلان خان و برادرش در اردیبهشت ۱۲۲۹ (آوریل ۱۸۵۰) اعدام شدند؛ جای آن روشن نیست (history.md، S2).',
    title: 'سرنوشت سالار',
    text: () => 'سالار در بند است و حکمش با شماست، جناب امیر.',
    detail: () => 'حسن خان سالار در بند است. شاه حکم او را به صدراعظم سپرده است.',
    trigger: () => false,
    options: [
      { id: 'execute', label: 'حکم اعدام، چنان که در تاریخ شد', effects: () => ['شورش برای همیشه پایان می‌یابد', 'پسر و برادرش هم با او می‌روند'], apply: s => { s.over.fate = 'execute'; } },
      { id: 'exile', label: 'زندان و تبعید به جای اعدام', effects: () => ['این راه در تاریخ پیموده نشد', 'خراسان آرام‌تر، دربار بدگمان‌تر'], apply: s => { s.over.fate = 'exile'; } },
    ],
  },
};
export const DECISION_ORDER = ['arrears', 'snow', 'samkhan', 'jafarqoli', 'offer', 'herat', 'shrine', 'insiders'];

function salarPays(s) { const f = fieldArmy(s); if (f) f.cav += 300; }
function hasGuns(s) { return govArmies(s).some(a => a.art >= 2); }
function heratAt(s) { return ['torbat', 'torshiz', 'nishapur', 'sabzevar'].find(id => s.cities[id].owner === 'gov') || 'shahrud'; }

function optionBlock(s, o) {
  if (o.can) { const r = o.can(s); if (r) return r; }
  if (o.cost && s.gold < o.cost) return `خزانه ${faNum(o.cost - s.gold)} تومان کم دارد.`;
  return null;
}

export function pendingDecision(s) {
  if (!s.decision) return null;
  const d = DECISIONS[s.decision.id];
  return {
    id: s.decision.id, who: d.who, title: d.title, text: d.text(s), detail: d.detail(s), history: d.history, source: d.source, final: !!d.final,
    options: d.options.map(o => {
      const why = optionBlock(s, o);
      const out = { id: o.id, label: o.label, effects: o.effects(s), ok: !why };
      if (why) out.reason = why;
      if (o.cost) out.cost = { gold: o.cost };
      return out;
    }),
  };
}

export function decisionCan(s, id, option) {
  if (!s.decision || s.decision.id !== id) return { ok: false, reason: 'تصمیمی در انتظار نیست.' };
  const d = DECISIONS[id], o = d.options.find(x => x.id === option);
  if (!o) return { ok: false, reason: 'این گزینه نیست.' };
  const why = optionBlock(s, o);
  if (why) return { ok: false, reason: why };
  return o.cost ? { ok: true, info: o.label, cost: { gold: o.cost } } : { ok: true, info: o.label };
}

export function decide(s, ctx, id, option) {
  const d = DECISIONS[id], o = d.options.find(x => x.id === option);
  s.decision = null;
  o.apply(s, ctx);
  s.flags['chose_' + id] = option;
  chronicle(s, d.who, `${d.title}: ${o.label}.`);
  if (id === 'salar_fate' && s.over) s.over.epilogue = s.over.epilogue.concat(fateText(option));
}

// a decision left open at month end: the cautious option is taken, and the advisor says so
export function autoDecide(s, ctx) {
  const d = DECISIONS[s.decision.id];
  let o = d.options.find(x => x.id === d.def);
  if (optionBlock(s, o)) o = d.options.find(x => !optionBlock(s, x)) || o;
  decide(s, ctx, s.decision.id, o.id);
  ctx.notes.push({ who: d.who, tone: 'info', title: d.title, text: `راه کم‌خطرتر را رفتیم: ${o.label}.`, detail: 'تا پایان ماه تصمیمی گرفته نشد؛ مشاور راه کم‌خطرتر را برگزید.', prio: 30 });
}

export function checkTriggers(s) {
  if (s.decision || s.over || s.flags.peace) return null;
  for (const id of DECISION_ORDER) {
    if (s.flags['ev_' + id]) continue;
    if (s.flags.lastDecision && s.turn - s.flags.lastDecision < 2 && id !== 'arrears') continue;   // two months apart
    if (!DECISIONS[id].trigger(s)) continue;
    s.flags['ev_' + id] = s.turn; s.flags.lastDecision = s.turn;
    s.decision = { id, turn: s.turn };
    return pendingDecision(s);
  }
  return null;
}

// month-end hooks of decisions (run before the economy)
export function decisionTick(s, ctx) {
  if (s.flags.insiders && s.cities.mashhad.owner === 'rebel') {
    if (s.cities.mashhad.siege) capture(s, ctx, 'mashhad', 'inside');
    else ctx.notes.push({ who: 'monshi', tone: 'warn', title: 'دروازه گشوده نشد', text: 'سپاهی پشت دروازه مشهد نبود و پاداش هدر رفت.', detail: 'یاران درون مشهد منتظر ماندند، اما سپاهی پشت دروازه نبود. پاداش رفت و کاری نشد.', prio: 60 });
    s.flags.insiders = 0;
  }
  if (s.flags.loanLeft > 0) s.flags.loanLeft--;
}

export function fateText(option) {
  return option === 'execute'
    ? ['سالار، پسرش امیر اسلان خان و برادرش محمدعلی خان اعدام شدند. در تاریخ هم چنین شد، در اردیبهشت ۱۲۲۹. شورشی که از ۱۸۴۶ آغاز شده بود پایان یافت.']
    : ['سالار به زندان رفت و جان به در برد. این راهی است که تاریخ نپیمود: در واقع او در اردیبهشت ۱۲۲۹ اعدام شد. خراسان کمی آرام‌تر شد و درباریان تا مدت‌ها پچ‌پچ کردند که صدراعظم با شورشیان نرم است.'];
}
