// Persian text helpers for the sim. Every number the player sees goes through faNum / faDigits.
// No U+200E / U+200F anywhere; ZWNJ (U+200C) is used inside words where Persian needs it.
import { MONTHS, cityById, faNum, faDigits, UNITS, BUILDINGS, KHANS } from './data.js';

export { faNum, faDigits };

export const cname = id => (cityById[id] ? cityById[id].fa : String(id));
export const monthFa = m => MONTHS[m - 1];
export const dateFa = d => `${MONTHS[d.m - 1]} ${faDigits(d.y)}`;
export const goldFa = n => `${faNum(n)} تومان`;
export const grainFa = n => `${faNum(n)} خروار`;
export const menFa = n => `${faNum(n)} نفر`;
export const monthsFa = n => `${faNum(n)} ماه`;
export const bfa = b => BUILDINGS[b].fa;
export const ufa = u => UNITS[u].fa;
export const khanFa = k => KHANS[k].fa;

export function joinFa(list) {
  const l = list.filter(Boolean);
  if (l.length <= 1) return l[0] || '';
  return l.slice(0, -1).join('، ') + ' و ' + l[l.length - 1];
}

export function signed(n) { return (n >= 0 ? '+' : '−') + faNum(Math.abs(n)); }

// men, guns as one short phrase: "۲٬۰۰۰ پیاده، ۳۰۰ سوار و ۲ توپ"
export function forceFa(a) {
  const parts = [];
  if (a.inf) parts.push(`${faNum(a.inf)} پیاده`);
  if (a.cav) parts.push(`${faNum(a.cav)} سوار`);
  if (a.art) parts.push(`${faNum(a.art)} توپ`);
  return parts.length ? joinFa(parts) : 'هیچ';
}

export const ADVISORS = {
  mostowfi: { fa: 'میرزا یوسف مستوفی', role: 'خزانه' },
  sardar:   { fa: 'سردار', role: 'سپاه' },
  anbardar: { fa: 'انباردار', role: 'غله' },
  monshi:   { fa: 'منشی', role: 'وقایع و سیاست' },
};

export const ODDS_FA = { crushing: 'برتری قاطع', good: 'برتری', even: 'برابر', poor: 'ضعف', hopeless: 'ضعف سخت' };
export const OWNER_FA = { gov: 'دولت', rebel: 'سالار', khan: 'خان' };
export const STANCE_FA = { hostile: 'دشمن', wavering: 'دودل', gov: 'هوادار دولت' };
export const HOW_FA = { assault: 'با یورش', surrender: 'با تسلیم', terms: 'با امان‌نامه', khan: 'با بیعت خان', inside: 'از درون' };

// Checks used by the tests: no invisible direction marks in any text the sim produces.
export const BAD_MARKS = /[\u200E\u200F\u202A-\u202E\u2066-\u2069]/;

// Shown before a new game. Every claim here is in docs/history.md (Salar from 1846; Mashhad rose in August 1848;
// Amir Kabir chief minister in Aban 1227 / Oct-Nov 1848; deficit about one million toman).
export const DISCLAIMER = 'این بازی از تاریخ الهام گرفته است، نه بازگویی دقیق آن. زمان، شمار سپاهیان و بسیاری از رویدادها ساده شده‌اند و برخی گزینه‌ها ساخته بازی است.';

export const INTRO = [
  { title: 'خراسان در آشوب', text: 'از سال ۱۸۴۶ میلادی، در روزگار محمدشاه، حسن خان سالار در خراسان سر به شورش برداشت. برخی خان‌های ایل‌ها با او همراه شدند و شهرها یکی‌یکی از دست دولت رفت.' },
  { title: 'مشهد بر می‌خیزد', text: 'در تابستان ۱۲۲۷ (اوت ۱۸۴۸) مردم مشهد بر سپاه دولت شوریدند. ده روز بعد محمدشاه درگذشت و ناصرالدین شاه جوان به تخت نشست.' },
  { title: 'صدراعظم تازه', text: 'در آبان ۱۲۲۷ میرزا تقی‌خان امیرکبیر صدراعظم شد. خزانه تهی بود و کسری را حدود یک میلیون تومان برآورد کردند. مشهد در دست سالار بود.' },
  { title: 'کار شما', text: 'جناب امیر، اکنون شما به جای امیرکبیر نشسته‌اید. خزانه را سامان دهید، سپاه بسازید، غله و انبار و کاروانسرا فراهم کنید و مشهد را پس بگیرید: با محاصره، با امان‌نامه یا با یورش. مشاوران هر ماه می‌گویند چه کم است و چرا.' },
];
