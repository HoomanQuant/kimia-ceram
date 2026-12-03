import type { CaseFile, DemoState, Slot } from "./model";

function sheet(title: string, kind: string) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="700" height="980" viewBox="0 0 700 980">
    <rect width="700" height="980" fill="#fffef8"/>
    <rect x="24" y="24" width="652" height="932" fill="none" stroke="#1c1917" stroke-width="2"/>
    <text x="350" y="78" text-anchor="middle" font-size="26" font-family="Tahoma">کیمیا سرام — تصویر ساختگی حواله</text>
    <text x="350" y="118" text-anchor="middle" font-size="16" font-family="Tahoma">${title} · ${kind}</text>
    <text x="48" y="180" font-size="16" font-family="Tahoma">این برگه نمونه است و سند واقعی کارخانه نیست.</text>
    <text x="48" y="214" font-size="16" font-family="Tahoma">قیمت، سایز و نام مشتری فقط روی همین تصویر فرض می‌شوند.</text>
    <text x="48" y="248" font-size="16" font-family="Tahoma">سامانه این مشخصات را دوباره نمی‌پرسد.</text>
    <text x="48" y="860" font-size="14" font-family="Tahoma">محل نمایش امضا و مهر — لایه جدا از فایل اصلی</text>
  </svg>`;
  return "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
}

function base(partial: Partial<CaseFile> & Pick<CaseFile, "id" | "step">): CaseFile {
  const route = partial.route ?? "normal";
  return {
    createdAt: "1404/09/10 09:00",
    createdBy: "سارا احمدی",
    route,
    needAccountant: true,
    needFinance: true,
    policyNote: "",
    note: "",
    originalName: partial.id + ".svg",
    originalUrl: sheet(partial.id, route === "export" ? "صادراتی" : "عادی"),
    rejected: false,
    rejectReason: "",
    returned: false,
    stopped: false,
    history: [{ at: "1404/09/10 09:00", actor: "سارا احمدی", action: "بارگذاری تصویر حواله", note: "فایل اصلی محفوظ است" }],
    marks: [],
    attachments: [],
    messages: [],
    exit: null,
    ...partial,
  };
}

const mark = (slot: Slot, user: string, title: string): CaseFile["marks"][number] => ({
  id: slot + user,
  slot,
  user,
  title,
  at: "1404/09/11 10:00",
  method: "stamp",
  stale: false,
});

const cases: CaseFile[] = [
  base({ id: "PR-1404-501", step: "salesMgr" }),
  base({ id: "PR-1404-502", step: "accountant", marks: [mark("sales", "سارا احمدی", "کارشناس فروش"), mark("salesMgr", "لیلا مرادی", "مدیر فروش")] }),
  base({
    id: "PR-1404-503",
    step: "ceo",
    route: "export",
    needAccountant: true,
    needFinance: false,
    policyNote: "صادراتی؛ مدیر مالی در این سیاست لازم نیست",
    marks: [mark("sales", "سارا احمدی", "کارشناس فروش"), mark("salesMgr", "لیلا مرادی", "مدیر فروش"), mark("accountant", "نگار سلیمانی", "حسابدار فروش")],
  }),
  base({
    id: "PR-1404-504",
    step: "scale",
    marks: [
      mark("sales", "سارا احمدی", "کارشناس فروش"),
      mark("salesMgr", "لیلا مرادی", "مدیر فروش"),
      mark("accountant", "نگار سلیمانی", "حسابدار فروش"),
      mark("finance", "بهروز کاظمی", "مدیر مالی"),
      mark("ceo", "کامران نیک‌پی", "مدیرعامل"),
    ],
  }),
  base({
    id: "PR-1404-505",
    step: "done",
    needAccountant: false,
    needFinance: false,
    policyNote: "بدون هر دو تأیید مالی",
    marks: [mark("sales", "سارا احمدی", "کارشناس فروش"), mark("salesMgr", "لیلا مرادی", "مدیر فروش"), mark("ceo", "کامران نیک‌پی", "مدیرعامل")],
    exit: {
      driver: "راننده نمونه",
      plate: "۲۲ ج ۴۵۶ ایران ۱۱",
      enteredAt: "1404/09/11 14:00",
      leftAt: "1404/09/11 15:10",
      tare: 8100,
      gross: 24600,
      note: "",
      operator: "مجید اکبری",
    },
  }),
  base({ id: "PR-1404-506", step: "sales", rejected: true, rejectReason: "تصویر ناخوانا است" }),
  base({ id: "PR-1404-507", step: "sales", returned: true, note: "برگشت مدیرعامل برای اصلاح تصویر" }),
];

export const STORAGE_KEY = "kimia-ceram-case-v2";

export function createSeed(): DemoState {
  return {
    session: null,
    staff: [
      { id: "u1", name: "کامران نیک‌پی", personnel: "1001", title: "مدیرعامل", unit: "مدیریت", username: "ceo", password: "1234", role: "ceo", active: true },
      { id: "u2", name: "لیلا مرادی", personnel: "1002", title: "مدیر فروش", unit: "فروش", username: "salesmgr", password: "1234", role: "salesManager", active: true },
      { id: "u3", name: "بهروز کاظمی", personnel: "1003", title: "مدیر مالی", unit: "مالی", username: "finance", password: "1234", role: "finance", active: true },
      { id: "u4", name: "نگار سلیمانی", personnel: "1004", title: "حسابدار", unit: "حسابداری", username: "account", password: "1234", role: "accountant", active: true },
      { id: "u5", name: "سارا احمدی", personnel: "1005", title: "کارشناس فروش", unit: "فروش", username: "sales", password: "1234", role: "sales", active: true },
      { id: "u6", name: "مجید اکبری", personnel: "1007", title: "مسئول باسکول و خروج", unit: "لجستیک", username: "scale", password: "1234", role: "weighbridge", active: true },
      { id: "u7", name: "مینا رفیعی", personnel: "1009", title: "مسئول بایگانی فروش", unit: "فروش", username: "archive", password: "1234", role: "archive", active: true },
      { id: "u8", name: "آرمین یوسفی", personnel: "1008", title: "مدیر سیستم", unit: "فناوری", username: "admin", password: "1234", role: "admin", active: true },
    ],
    cases,
    notices: [
      { id: "n1", text: "پرونده PR-1404-501 منتظر مدیر فروش است.", at: "1404/09/12 08:00", caseId: "PR-1404-501", read: false },
      { id: "n2", text: "پرونده PR-1404-504 آماده باسکول است.", at: "1404/09/12 08:20", caseId: "PR-1404-504", read: false },
    ],
    policy: {
      normal: { accountant: true, finance: true },
      export: { accountant: true, finance: false },
    },
  };
}
