import type { Role, Staff } from "./model";

/** نقش‌هایی که کاربر هنگام ثبت‌نام می‌تواند انتخاب کند (مدیر سیستم فقط توسط مدیر ساخته می‌شود) */
export const SIGNUP_ROLES: { role: Role; title: string; unit: string }[] = [
  { role: "sales", title: "کارشناس فروش", unit: "فروش" },
  { role: "salesManager", title: "مدیر فروش", unit: "فروش" },
  { role: "accountant", title: "حسابدار", unit: "حسابداری" },
  { role: "finance", title: "مدیر مالی", unit: "مالی" },
  { role: "ceo", title: "مدیرعامل", unit: "مدیریت" },
  { role: "weighbridge", title: "مسئول باسکول و خروج", unit: "لجستیک" },
  { role: "archive", title: "مسئول بایگانی فروش", unit: "فروش" },
];

const ITER = 150_000;
const b64 = (u: Uint8Array) => btoa(String.fromCharCode(...u));
const unb64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

async function derive(password: string, salt: Uint8Array): Promise<string> {
  if (!globalThis.crypto?.subtle) throw new Error("no-crypto");
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: salt as BufferSource, iterations: ITER }, key, 256);
  return b64(new Uint8Array(bits));
}

export const normUser = (u: string) => u.trim().toLowerCase();

export async function verifyLogin(staff: Staff[], username: string, password: string): Promise<Staff | null> {
  const s = staff.find((x) => normUser(x.username) === normUser(username) && x.active);
  if (!s) return null;
  if (s.hash && s.salt) return (await derive(password, unb64(s.salt))) === s.hash ? s : null;
  return s.password === password ? s : null; // حساب‌های آزمایشی اولیه
}

export type SignupInput = { name: string; username: string; password: string; role: Role };

export function validateSignup(staff: Staff[], i: SignupInput & { confirm: string }): string | null {
  if (i.name.trim().length < 3) return "نام و نام خانوادگی را کامل وارد کنید.";
  if (!/^[a-zA-Z0-9_.]{3,20}$/.test(i.username.trim())) return "نام کاربری باید ۳ تا ۲۰ حرف انگلیسی، عدد، نقطه یا _ باشد.";
  if (staff.some((s) => normUser(s.username) === normUser(i.username))) return "این نام کاربری قبلاً ثبت شده است.";
  if (i.password.length < 6) return "رمز حداقل ۶ کاراکتر باشد.";
  if (i.password !== i.confirm) return "تکرار رمز با رمز یکی نیست.";
  return null;
}

export async function buildStaff(staff: Staff[], i: SignupInput): Promise<Staff> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const hash = await derive(i.password, salt);
  const r = SIGNUP_ROLES.find((x) => x.role === i.role) ?? SIGNUP_ROLES[0];
  const nextNo = Math.max(2000, ...staff.map((s) => parseInt(s.personnel, 10) || 0)) + 1;
  return {
    id: "u" + Date.now().toString(36),
    name: i.name.trim(),
    personnel: String(nextNo),
    title: r.title,
    unit: r.unit,
    username: i.username.trim(),
    password: "",
    salt: b64(salt),
    hash,
    role: r.role,
    active: true,
  };
}
