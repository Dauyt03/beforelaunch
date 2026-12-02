export const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

/** floor, устойчивый к ошибкам плавающей точки (629.9999999 → 630). */
export const safeFloor = (v: number) => Math.floor(Math.round(v * 1e6) / 1e6);

export const round1 = (v: number) => Math.round(v * 10) / 10;

export const roundTo10 = (v: number) => Math.round(v / 10) * 10;

export function assertMoney(name: string, v: number) {
  if (!Number.isFinite(v) || !Number.isSafeInteger(v)) {
    throw new Error(`Некорректное денежное значение ${name}: ${v}`);
  }
}

const nf = new Intl.NumberFormat('ru-KZ', { maximumFractionDigits: 0 });
const nf1 = new Intl.NumberFormat('ru-KZ', { maximumFractionDigits: 1 });

export const fmtNum = (v: number) => nf.format(v);
export const fmtNum1 = (v: number) => nf1.format(v);
export const fmtMoney = (v: number) => `${v < 0 ? '−' : ''}${nf.format(Math.abs(v))} ₸`;
export const fmtSigned = (v: number) => `${v > 0 ? '+' : v < 0 ? '−' : ''}${nf.format(Math.abs(v))} ₸`;
export const fmtShortMoney = (v: number) => {
  const a = Math.abs(v);
  const s = v < 0 ? '−' : '';
  if (a >= 1_000_000) return `${s}${nf1.format(a / 1_000_000)} млн ₸`;
  if (a >= 1_000) return `${s}${nf1.format(a / 1_000)} тыс. ₸`;
  return `${s}${nf.format(a)} ₸`;
};
export const fmtPct = (v: number) => `${nf1.format(v)}%`;

export function plural(n: number, one: string, few: string, many: string) {
  const a = Math.abs(n) % 100;
  const b = a % 10;
  if (a > 10 && a < 20) return many;
  if (b > 1 && b < 5) return few;
  if (b === 1) return one;
  return many;
}

export function uid(prefix: string) {
  const r = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now().toString(36)}${r}`;
}

/** Расход со знаком минус; ноль выводится без знака. */
export const fmtMinus = (v: number) => (v === 0 ? fmtMoney(0) : `−${fmtMoney(v)}`);

/** Подпись оси: точность зависит от шага, чтобы подписи не повторялись. */
export const fmtAxisMoney = (v: number, step: number) => {
  const a = Math.abs(v);
  const s = v < 0 ? '−' : '';
  const f = (x: number, d: number) => new Intl.NumberFormat('ru-KZ', { maximumFractionDigits: d }).format(x);
  if (a >= 1_000_000) return `${s}${f(a / 1_000_000, step < 100_000 ? 2 : 1)} млн ₸`;
  if (a >= 1_000) return `${s}${f(a / 1_000, step < 100 ? 2 : step < 1000 ? 1 : 0)} тыс. ₸`;
  return `${s}${f(a, 0)} ₸`;
};
