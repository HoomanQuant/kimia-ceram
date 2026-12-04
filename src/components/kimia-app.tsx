import { useEffect, useRef, useState, type PointerEvent } from "react";
import { Bell, FileText, LayoutDashboard, LogOut, Menu, Scale, Search, Settings, Upload, Users, X } from "lucide-react";
import {
  approvalsComplete,
  caseStatus,
  nowStamp,
  pathOf,
  SLOT_LABEL,
  SLOT_ROLE,
  type CaseFile,
  type DemoState,
  type Mark,
  type Role,
  type Slot,
  type Step,
} from "@/lib/demo/model";
import { createSeed, STORAGE_KEY } from "@/lib/demo/seed";
import { cloudEnabled as CLOUD } from "@/lib/cloud/client";
import { useCloud } from "@/lib/cloud/use-cloud";
import { buildStaff, SIGNUP_ROLES, validateSignup, verifyLogin } from "@/lib/demo/accounts";

type Page = "dash" | "inbox" | "new" | "cases" | "file" | "scale" | "archive" | "notices" | "reports" | "staff" | "settings";

const NAV: { id: Page; label: string; roles: Role[] }[] = [
  { id: "dash", label: "داشبورد", roles: ["admin", "ceo", "salesManager", "finance", "accountant", "sales", "archive", "weighbridge"] },
  { id: "inbox", label: "کارتابل", roles: ["admin", "ceo", "salesManager", "finance", "accountant", "sales", "archive", "weighbridge"] },
  { id: "new", label: "پرونده جدید", roles: ["admin", "sales", "salesManager"] },
  { id: "cases", label: "پرونده‌ها", roles: ["admin", "ceo", "salesManager", "finance", "accountant", "sales", "archive", "weighbridge"] },
  { id: "scale", label: "باسکول و خروج", roles: ["admin", "weighbridge", "ceo"] },
  { id: "archive", label: "بایگانی فروش", roles: ["admin", "archive", "salesManager", "ceo"] },
  { id: "notices", label: "اعلان‌ها", roles: ["admin", "ceo", "salesManager", "finance", "accountant", "sales", "archive", "weighbridge"] },
  { id: "reports", label: "گزارش‌ها", roles: ["admin", "ceo", "salesManager", "finance"] },
  { id: "staff", label: "کارکنان", roles: ["admin"] },
  { id: "settings", label: "سیاست تأیید", roles: ["admin", "salesManager"] },
];

function canAct(role: Role, c: CaseFile) {
  if (c.rejected || c.stopped || c.step === "done" || c.step === "scale") return false;
  if (role === "admin") return true;
  return SLOT_ROLE[c.step] === role;
}

function canReturn(role: Role) {
  return role === "admin" || role === "ceo" || role === "salesManager" || role === "finance";
}

export function KimiaApp() {
  const [data, setData] = useState<DemoState>(() => (CLOUD ? { session: null, staff: [], cases: [], notices: [], policy: createSeed().policy } : createSeed()));
  const [booted, setBooted] = useState(false);
  const [page, setPage] = useState<Page>("dash");
  const [openId, setOpenId] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const [toast, setToast] = useState("");
  const [menu, setMenu] = useState(false);
  const [user, setUser] = useState("");
  const [pass, setPass] = useState("");
  const [mode, setMode] = useState<"login" | "signup">("login");
  const [reg, setReg] = useState({ name: "", username: "", password: "", confirm: "", role: "sales" as Role });
  const [busy, setBusy] = useState(false);

  const cloud = useCloud(data, setData);

  useEffect(() => {
    if (CLOUD) {
      setBooted(true);
      return;
    }
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) setData(JSON.parse(raw) as DemoState);
    } catch {
      /* seed */
    }
    setBooted(true);
  }, []);
  useEffect(() => {
    if (booted && !CLOUD) localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  }, [data, booted]);

  function ping(text: string, ms = 2200) {
    setToast(text);
    window.setTimeout(() => setToast(""), ms);
  }
  function patch(fn: (d: DemoState) => DemoState) {
    setData(fn);
  }
  const me = data.staff.find((s) => s.id === data.session) ?? null;
  const meId = me?.id;
  const meRole = me?.role;
  useEffect(() => {
    if (meId) setPage(meRole === "weighbridge" ? "scale" : meRole === "archive" ? "archive" : "dash");
  }, [meId, meRole]);

  function notify(text: string, caseId: string, d: DemoState): DemoState {
    return { ...d, notices: [{ id: "n" + Date.now(), text, at: nowStamp(), caseId, read: false }, ...d.notices] };
  }
  function enter(found: DemoState["staff"][number]) {
    patch((d) => ({ ...d, session: found.id }));
    setPage(found.role === "weighbridge" ? "scale" : found.role === "archive" ? "archive" : "dash");
  }
  async function login(username: string, password: string) {
    setBusy(true);
    try {
      if (CLOUD) {
        const r = await cloud.login(username, password);
        if (r.error) ping(r.error, 4000);
        return;
      }
      const found = await verifyLogin(data.staff, username, password);
      if (!found) return ping("نام کاربری یا رمز اشتباه است");
      enter(found);
    } catch {
      ping("ورود در این مرورگر پشتیبانی نمی‌شود");
    } finally {
      setBusy(false);
    }
  }
  async function signup() {
    const err = validateSignup(CLOUD ? [] : data.staff, reg);
    if (err) return ping(err);
    setBusy(true);
    try {
      if (CLOUD) {
        const r = await cloud.signup(reg);
        if (r.error) ping(r.error, 4500);
        else if (r.info) {
          ping(r.info, 5000);
          setMode("login");
        }
        if (!r.error) setReg({ name: "", username: "", password: "", confirm: "", role: "sales" });
        return;
      }
      const st = await buildStaff(data.staff, reg);
      setData((d) => ({ ...d, staff: [...d.staff, st], session: st.id }));
      setPage(st.role === "weighbridge" ? "scale" : st.role === "archive" ? "archive" : "dash");
      setReg({ name: "", username: "", password: "", confirm: "", role: "sales" });
    } catch {
      ping("ثبت‌نام در این مرورگر پشتیبانی نمی‌شود");
    } finally {
      setBusy(false);
    }
  }

  if (CLOUD && !cloud.ready) {
    return <div className="grid min-h-screen place-items-center bg-night text-sm text-card">در حال بارگذاری…</div>;
  }

  if (!me) {
    return (
      <div className="min-h-screen bg-night text-card">
        <Banner />
        <div className="mx-auto grid min-h-[calc(100vh-40px)] max-w-5xl items-center gap-8 px-4 py-8 md:grid-cols-2">
          <div>
            <p className="text-sm text-clay-soft">کیمیا سرام</p>
            <h1 className="mt-2 text-3xl font-bold leading-tight">گردش دیجیتال حواله</h1>
            <p className="mt-3 text-sm leading-7 text-line">
              حواله در نرم‌افزار فروش کارخانه صادر شده است. اینجا فقط تصویر یا PDF همان حواله بارگذاری می‌شود و تأییدها دیجیتال می‌مانند. چاپ اجباری نیست.
            </p>
          </div>
          <form
            className="rounded-2xl bg-card p-6 text-ink"
            onSubmit={(e) => {
              e.preventDefault();
              if (busy) return;
              if (mode === "login") void login(user.trim(), pass);
              else void signup();
            }}
          >
            <div className="mb-4 grid grid-cols-2 gap-1 rounded-lg bg-paper p-1 text-sm">
              <button type="button" onClick={() => setMode("login")} className={`rounded-md py-2 ${mode === "login" ? "bg-clay text-card" : ""}`}>ورود</button>
              <button type="button" onClick={() => setMode("signup")} className={`rounded-md py-2 ${mode === "signup" ? "bg-clay text-card" : ""}`}>ثبت‌نام</button>
            </div>
            {mode === "login" ? (
              <>
                <input value={user} onChange={(e) => setUser(e.target.value)} placeholder="نام کاربری" autoComplete="username" dir="ltr" className="mb-2 w-full rounded-lg border border-line px-3 py-2 text-right" />
                <input type="password" value={pass} onChange={(e) => setPass(e.target.value)} placeholder="رمز عبور" autoComplete="current-password" dir="ltr" className="mb-3 w-full rounded-lg border border-line px-3 py-2 text-right" />
              </>
            ) : (
              <>
                <input value={reg.name} onChange={(e) => setReg({ ...reg, name: e.target.value })} placeholder="نام و نام خانوادگی" autoComplete="name" className="mb-2 w-full rounded-lg border border-line px-3 py-2" />
                <input value={reg.username} onChange={(e) => setReg({ ...reg, username: e.target.value })} placeholder="نام کاربری (انگلیسی)" autoComplete="username" dir="ltr" className="mb-2 w-full rounded-lg border border-line px-3 py-2 text-right" />
                <select value={reg.role} onChange={(e) => setReg({ ...reg, role: e.target.value as Role })} className="mb-2 w-full rounded-lg border border-line bg-white px-3 py-2">
                  {SIGNUP_ROLES.map((r) => <option key={r.role} value={r.role}>{r.title}</option>)}
                </select>
                <input type="password" value={reg.password} onChange={(e) => setReg({ ...reg, password: e.target.value })} placeholder="رمز عبور (حداقل ۶ کاراکتر)" autoComplete="new-password" dir="ltr" className="mb-2 w-full rounded-lg border border-line px-3 py-2 text-right" />
                <input type="password" value={reg.confirm} onChange={(e) => setReg({ ...reg, confirm: e.target.value })} placeholder="تکرار رمز عبور" autoComplete="new-password" dir="ltr" className="mb-3 w-full rounded-lg border border-line px-3 py-2 text-right" />
              </>
            )}
            <button disabled={busy} className="w-full rounded-lg bg-clay py-2.5 text-card disabled:opacity-60" type="submit">{mode === "login" ? "ورود" : "ساخت حساب و ورود"}</button>
            <p className="mt-3 text-center text-xs text-muted">{CLOUD ? (mode === "signup" ? "حساب جدید پس از تأیید مدیر سیستم فعال می‌شود (کاربر اول، مدیر سیستم است)." : "حساب شما روی سرور ذخیره شده و روی همه دستگاه‌ها کار می‌کند.") : "حساب‌ها فعلاً فقط روی همین دستگاه ذخیره می‌شوند."}</p>
          </form>
        </div>
      </div>
    );
  }

  const who = me;
  const nav = NAV.filter((n) => n.roles.includes(who.role));
  const open = data.cases.find((c) => c.id === openId) ?? null;
  const visible = data.cases.filter((c) => `${c.id} ${c.note} ${c.originalName}`.includes(q.trim()));

  function go(p: Page, id?: string) {
    if (id) setOpenId(id);
    setPage(p);
    setMenu(false);
  }

  function updateCase(id: string, fn: (c: CaseFile) => CaseFile, note: string) {
    patch((d) => notify(note, id, { ...d, cases: d.cases.map((c) => (c.id === id ? fn(c) : c)) }));
  }

  function approve(id: string, method: "stamp" | "sign", dataUrl?: string) {
    const c = data.cases.find((x) => x.id === id);
    if (!c || !canAct(who.role, c)) return ping("این مرحله برای نقش شما نیست");
    const slot = c.step as Slot;
    const path = pathOf(c);
    const idx = path.indexOf(slot);
    const next: Step = idx < path.length - 1 ? path[idx + 1] : "scale";
    const mark: Mark = {
      id: "m" + Date.now(),
      slot,
      user: who.name,
      title: who.title,
      at: nowStamp(),
      method,
      dataUrl,
      stale: false,
    };
    updateCase(
      id,
      (row) => ({
        ...row,
        step: next,
        returned: false,
        marks: [...row.marks.filter((m) => !(m.slot === slot && m.stale)), mark],
        history: [...row.history, { at: nowStamp(), actor: who.name, action: method === "sign" ? "امضای دستی نمایشی" : "تأیید و مهر نمایشی", note: SLOT_LABEL[slot] }],
      }),
      next === "scale" ? "تأییدها کامل شد و پرونده به باسکول و بایگانی رفت." : "پرونده به مرحله بعد رفت.",
    );
    ping("تأیید نمایشی ثبت شد");
  }

  function newVersion(id: string, name: string, url: string) {
    updateCase(
      id,
      (c) => ({
        ...c,
        versions: [...(c.versions ?? []), { name: c.originalName, url: c.originalUrl, at: nowStamp(), by: who.name }],
        originalName: name,
        originalUrl: url,
        step: "sales",
        returned: true,
        rejected: false,
        marks: c.marks.map((m) => ({ ...m, stale: true })),
        history: [...c.history, { at: nowStamp(), actor: who.name, action: "نسخه جدید فایل", note: `${name} — نسخه قبلی حفظ شد؛ تأییدهای قبلی باطل شد` }],
      }),
      "نسخه جدید فایل بارگذاری شد.",
    );
  }

  function reject(id: string) {
    const reason = window.prompt("علت رد") ?? "";
    if (!reason.trim()) return;
    updateCase(
      id,
      (c) => ({
        ...c,
        rejected: true,
        rejectReason: reason.trim(),
        history: [...c.history, { at: nowStamp(), actor: who.name, action: "رد", note: reason.trim() }],
      }),
      "پرونده رد شد.",
    );
  }

  function sendBack(id: string, to: Slot, reason: string) {
    if (!canReturn(who.role)) return ping("مجوز برگشت ندارید");
    updateCase(
      id,
      (c) => {
        const path = pathOf(c);
        const cut = path.indexOf(to);
        return {
          ...c,
          step: to,
          returned: true,
          rejected: false,
          stopped: false,
          marks: c.marks.map((m) => ({ ...m, stale: path.indexOf(m.slot) > cut ? true : m.stale })),
          history: [...c.history, { at: nowStamp(), actor: who.name, action: "برگشت برای اصلاح", note: `${SLOT_LABEL[to]} — ${reason}` }],
        };
      },
      "پرونده برای اصلاح برگشت داده شد.",
    );
    ping("برگشت ثبت شد. تأییدهای قبلی حذف نشدند.");
  }

  function refer(id: string, to: Slot, reason: string) {
    updateCase(
      id,
      (c) => ({
        ...c,
        step: to,
        history: [...c.history, { at: nowStamp(), actor: who.name, action: "ارجاع", note: `${SLOT_LABEL[to]} — ${reason}` }],
      }),
      "پرونده ارجاع شد.",
    );
  }

  function stop(id: string) {
    const reason = window.prompt("علت توقف") ?? "";
    if (!reason.trim()) return;
    updateCase(id, (c) => ({ ...c, stopped: true, history: [...c.history, { at: nowStamp(), actor: who.name, action: "توقف", note: reason.trim() }] }), "پرونده متوقف شد.");
  }

  return (
    <div className="min-h-screen bg-paper text-ink">
      <Banner />
      <div className="flex min-h-[calc(100vh-36px)]">
        <aside className={`no-print fixed inset-y-9 z-20 w-64 bg-night text-card transition-transform md:static md:translate-x-0 ${menu ? "translate-x-0" : "translate-x-full md:translate-x-0"}`}>
          <div className="flex items-center justify-between border-b border-white/10 px-4 py-4">
            <div>
              <div className="font-bold">کیمیا سرام</div>
              <div className="text-xs text-line">حواله دیجیتال — دمو</div>
            </div>
            <button className="md:hidden" type="button" onClick={() => setMenu(false)} aria-label="بستن"><X size={18} /></button>
          </div>
          <nav className="space-y-1 p-3">
            {nav.map((item) => (
              <button key={item.id} type="button" onClick={() => go(item.id)} className={`flex w-full items-center gap-2 rounded-lg px-3 py-2.5 text-sm ${page === item.id ? "bg-clay text-card" : "hover:bg-white/10"}`}>
                <Icon id={item.id} />
                {item.label}
              </button>
            ))}
          </nav>
          <div className="border-t border-white/10 p-4 text-sm">
            <div>{who.name}</div>
            <div className="text-xs text-line">{who.title}</div>
            <button type="button" className="mt-3 flex items-center gap-1 text-xs" onClick={() => (CLOUD ? void cloud.logout() : patch((d) => ({ ...d, session: null })))}>
              <LogOut size={14} /> خروج
            </button>
          </div>
        </aside>
        {menu && <button className="fixed inset-0 z-10 bg-black/40 md:hidden" aria-label="بستن" onClick={() => setMenu(false)} />}
        <div className="min-w-0 flex-1">
          <header className="no-print sticky top-9 z-10 flex items-center gap-3 border-b border-line bg-card px-4 py-3">
            <button type="button" className="md:hidden" onClick={() => setMenu(true)} aria-label="منو"><Menu /></button>
            <h1 className="font-semibold">{page === "file" ? "پرونده حواله" : nav.find((n) => n.id === page)?.label}</h1>
            <div className="relative mr-auto w-full max-w-xs">
              <Search className="pointer-events-none absolute top-2.5 right-2 text-muted" size={16} />
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="شماره پرونده" className="w-full rounded-lg border border-line bg-paper py-2 pr-8 pl-3 text-sm" />
            </div>
            <button type="button" onClick={() => go("notices")} aria-label="اعلان‌ها" className="relative">
              <Bell size={18} />
              {data.notices.some((n) => !n.read) && <span className="absolute -top-1 -left-1 h-2 w-2 rounded-full bg-clay" />}
            </button>
          </header>
          <main className="page-in p-4 md:p-6">
            {page === "dash" && <Dash cases={data.cases} role={who.role} onOpen={(id) => go("file", id)} />}
            {page === "inbox" && (
              <List
                rows={data.cases.filter((c) => canAct(who.role, c) || (who.role === "weighbridge" && c.step === "scale" && !c.rejected && !c.stopped) || (who.role === "sales" && (c.rejected || c.returned)))}
                onOpen={(id) => go("file", id)}
              />
            )}
            {page === "new" && (
              <NewCase
                policy={data.policy}
                canOverride={who.role === "admin" || who.role === "salesManager"}
                onCreate={(item) => {
                  const row: CaseFile = {
                    ...item,
                    id: "PR-1404-" + String(600 + data.cases.length),
                    createdAt: nowStamp(),
                    createdBy: who.name,
                    step: "salesMgr",
                    rejected: false,
                    rejectReason: "",
                    returned: false,
                    stopped: false,
                    history: [{ at: nowStamp(), actor: who.name, action: "بارگذاری تصویر حواله", note: item.originalName }],
                    marks: [],
                    attachments: [],
                    messages: [],
                    exit: null,
                  };
                  patch((d) => notify("پرونده " + row.id + " ساخته شد.", row.id, { ...d, cases: [row, ...d.cases] }));
                  ping("پرونده ساخته شد. مشخصات روی تصویر می‌ماند و دوباره پرسیده نشد.");
                  go("file", row.id);
                }}
              />
            )}
            {page === "cases" && <List rows={visible} onOpen={(id) => go("file", id)} />}
            {page === "file" && open && (
              <CaseView
                c={open}
                role={who.role}
                actor={who.name}
                title={who.title}
                onApprove={(method, url) => approve(open.id, method, url)}
                onReject={() => reject(open.id)}
                onBack={(to, reason) => sendBack(open.id, to, reason)}
                onRefer={(to, reason) => refer(open.id, to, reason)}
                onStop={() => stop(open.id)}
                onMessage={(text) =>
                  updateCase(open.id, (c) => ({ ...c, messages: [...c.messages, { id: "m" + Date.now(), who: who.name, at: nowStamp(), text }] }), "پیام جدید در پرونده")
                }
                onNewVersion={(name, url) => newVersion(open.id, name, url)}
                onAttach={(file) => updateCase(open.id, (c) => ({ ...c, attachments: [...c.attachments, file] }), "پیوست اضافه شد")}
              />
            )}
            {page === "scale" && (
              <ScaleBoard
                rows={data.cases.filter((c) => c.step === "scale" || c.step === "done")}
                can={who.role === "admin" || who.role === "weighbridge"}
                onSave={(id, exit) => {
                  const c = data.cases.find((x) => x.id === id);
                  if (!c || c.step !== "scale" || c.rejected || c.stopped || c.returned || !approvalsComplete(c)) {
                    return ping("خروج مجاز نیست؛ تأییدهای الزامی کامل نیست.");
                  }
                  updateCase(
                    id,
                    (row) => ({
                      ...row,
                      step: "done",
                      exit: { ...exit, operator: who.name },
                      history: [...row.history, { at: nowStamp(), actor: who.name, action: "تأیید خروج", note: String(exit.gross - exit.tare) }],
                    }),
                    "خروج تکمیل شد و در بایگانی ماند.",
                  );
                  ping("خروج ثبت شد");
                }}
              />
            )}
            {page === "archive" && (
              <List rows={data.cases.filter((c) => (c.step === "scale" || c.step === "done") && (!q || c.id.includes(q)))} onOpen={(id) => go("file", id)} />
            )}
            {page === "notices" && (
              <section className="rounded-2xl border border-line bg-card">
                {data.notices.map((n) => (
                  <button
                    key={n.id}
                    type="button"
                    className="block w-full border-b border-line px-4 py-3 text-right"
                    onClick={() => {
                      patch((d) => ({ ...d, notices: d.notices.map((x) => (x.id === n.id ? { ...x, read: true } : x)) }));
                      if (n.caseId) go("file", n.caseId);
                    }}
                  >
                    <div className={n.read ? "text-muted" : "font-medium"}>{n.text}</div>
                    <div className="text-xs text-muted">{n.at}</div>
                  </button>
                ))}
              </section>
            )}
            {page === "reports" && <Reports cases={visible} />}
            {page === "staff" && (
              <StaffTable
                staff={data.staff}
                onToggle={(id) => patch((d) => ({ ...d, staff: d.staff.map((s) => (s.id === id ? { ...s, active: !s.active } : s)) }))}
              />
            )}
            {page === "settings" && (
              <PolicyEditor
                policy={data.policy}
                onChange={(policy) => {
                  patch((d) => ({ ...d, policy }));
                  ping("سیاست پیش‌فرض ذخیره شد. پرونده‌های قبلی عوض نشدند.");
                }}
              />
            )}
            {who.role === "admin" && (
              <button
                type="button"
                className="no-print mt-6 text-xs text-muted underline"
                onClick={() => {
                  const fresh = createSeed();
                  fresh.session = who.id;
                  setData(fresh);
                  ping("داده نمایشی بازنشانی شد");
                }}
              >
                بازنشانی داده‌های نمایشی
              </button>
            )}
          </main>
        </div>
      </div>
      {CLOUD && cloud.syncError && <div className="no-print fixed top-10 left-1/2 z-30 -translate-x-1/2 rounded-full bg-bad px-4 py-1.5 text-xs text-card">ارسال به سرور ناموفق بود؛ دوباره تلاش می‌شود.</div>}
      {toast && <div className="fixed bottom-4 left-1/2 z-30 -translate-x-1/2 rounded-full bg-night px-4 py-2 text-sm text-card">{toast}</div>}
    </div>
  );
}

function Banner() {
  return <div className="no-print sticky top-0 z-30 bg-clay px-3 py-2 text-center text-xs text-card">نسخه نمایشی – اطلاعات غیرواقعی. مهر و امضا فاقد اعتبار حقوقی است.</div>;
}

function Icon({ id }: { id: Page }) {
  const common = { size: 16 };
  if (id === "new") return <Upload {...common} />;
  if (id === "scale") return <Scale {...common} />;
  if (id === "staff") return <Users {...common} />;
  if (id === "settings") return <Settings {...common} />;
  if (id === "notices") return <Bell {...common} />;
  if (id === "cases" || id === "archive" || id === "file") return <FileText {...common} />;
  return <LayoutDashboard {...common} />;
}

function Dash({ cases, role, onOpen }: { cases: CaseFile[]; role: Role; onOpen: (id: string) => void }) {
  const waiting = cases.filter((c) => !c.rejected && !c.stopped && c.step !== "done" && c.step !== "scale").length;
  const cards = [
    ["کل پرونده‌ها", String(cases.length)],
    ["در انتظار تأیید", String(waiting)],
    ["برگشتی", String(cases.filter((c) => c.returned).length)],
    ["آماده باسکول", String(cases.filter((c) => c.step === "scale").length)],
    ["خروج تکمیل", String(cases.filter((c) => c.step === "done").length)],
    ["رد شده", String(cases.filter((c) => c.rejected).length)],
  ];
  return (
    <div className="space-y-4">
      <p className="text-sm text-muted">نمای {role === "weighbridge" ? "باسکول" : role === "archive" ? "بایگانی" : "مدیریتی"} — اعداد از داده آزمایشی است.</p>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {cards.map(([l, v]) => (
          <div key={l} className="rounded-2xl border border-line bg-card p-4">
            <div className="text-sm text-muted">{l}</div>
            <div className="text-2xl font-bold">{v}</div>
          </div>
        ))}
      </div>
      <List rows={cases.slice(0, 5)} onOpen={onOpen} />
    </div>
  );
}

function List({ rows, onOpen }: { rows: CaseFile[]; onOpen: (id: string) => void }) {
  if (!rows.length) return <p className="rounded-2xl border border-line bg-card p-4 text-sm text-muted">موردی در این فهرست نیست.</p>;
  return (
    <div className="overflow-x-auto rounded-2xl border border-line bg-card">
      <table className="w-full text-sm">
        <thead className="text-muted">
          <tr>
            {["پرونده", "نوع", "وضعیت", "سیاست مالی", ""].map((h) => (
              <th key={h} className="px-3 py-2 text-right font-medium">{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((c) => (
            <tr key={c.id} className="border-t border-line">
              <td className="px-3 py-2 font-medium">{c.id}</td>
              <td className="px-3 py-2">{c.route === "export" ? "صادراتی" : "عادی"}</td>
              <td className="px-3 py-2">{caseStatus(c)}</td>
              <td className="px-3 py-2 text-xs text-muted">{c.needAccountant ? "حسابدار" : "بدون حسابدار"} / {c.needFinance ? "مالی" : "بدون مالی"}</td>
              <td className="px-3 py-2"><button type="button" className="text-clay" onClick={() => onOpen(c.id)}>باز کردن</button></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function NewCase({
  policy,
  canOverride,
  onCreate,
}: {
  policy: DemoState["policy"];
  canOverride: boolean;
  onCreate: (c: Pick<CaseFile, "route" | "needAccountant" | "needFinance" | "policyNote" | "note" | "originalName" | "originalUrl">) => void;
}) {
  const [route, setRoute] = useState<"normal" | "export">("normal");
  const defaults = route === "export" ? policy.export : policy.normal;
  const [acc, setAcc] = useState(defaults.accountant);
  const [fin, setFin] = useState(defaults.finance);
  const [note, setNote] = useState("");
  const [policyNote, setPolicyNote] = useState("");
  const [file, setFile] = useState<{ name: string; url: string } | null>(null);
  useEffect(() => {
    setAcc(defaults.accountant);
    setFin(defaults.finance);
  }, [defaults.accountant, defaults.finance]);
  return (
    <form
      className="max-w-xl space-y-3 rounded-2xl border border-line bg-card p-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (!file) return;
        onCreate({
          route,
          needAccountant: canOverride ? acc : defaults.accountant,
          needFinance: canOverride ? fin : defaults.finance,
          policyNote,
          note,
          originalName: file.name,
          originalUrl: file.url,
        });
      }}
    >
      <h2 className="font-semibold">ایجاد پرونده جدید حواله</h2>
      <p className="text-sm text-muted">فقط تصویر، اسکرین‌شات یا PDF حواله‌ای که قبلاً در نرم‌افزار فروش صادر شده. قیمت و مشخصات مشتری پرسیده نمی‌شود.</p>
      <input
        required
        type="file"
        accept="image/*,.pdf"
        capture="environment"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (!f) return;
          if (f.size > 450_000) return window.alert("در این نسخه آزمایشی فایل را زیر ۴۵۰ کیلوبایت بگذارید.");
          const reader = new FileReader();
          reader.onload = () => setFile({ name: f.name, url: String(reader.result) });
          reader.readAsDataURL(f);
        }}
      />
      {file?.url.startsWith("data:image") && <img src={file.url} alt="پیش‌نمایش" className="max-h-48 rounded border border-line" />}
      <label className="block text-sm">نوع حواله
        <select value={route} onChange={(e) => setRoute(e.target.value as "normal" | "export")} className="mt-1 w-full rounded-lg border border-line px-2 py-2">
          <option value="normal">عادی</option>
          <option value="export">صادراتی</option>
        </select>
      </label>
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={canOverride ? acc : defaults.accountant} disabled={!canOverride} onChange={(e) => setAcc(e.target.checked)} /> تأیید حسابدار لازم است</label>
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={canOverride ? fin : defaults.finance} disabled={!canOverride} onChange={(e) => setFin(e.target.checked)} /> تأیید مدیر مالی لازم است</label>
      {canOverride && <input value={policyNote} onChange={(e) => setPolicyNote(e.target.value)} placeholder="علت تغییر مسیر، اگر با پیش‌فرض فرق دارد" className="w-full rounded-lg border border-line px-3 py-2 text-sm" />}
      <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="توضیح اختیاری" className="w-full rounded-lg border border-line px-3 py-2 text-sm" />
      <button className="rounded-lg bg-clay px-4 py-2 text-sm text-card" type="submit">ثبت پرونده</button>
    </form>
  );
}

function CaseView(props: {
  c: CaseFile;
  role: Role;
  actor: string;
  title: string;
  onApprove: (method: "stamp" | "sign", dataUrl?: string) => void;
  onReject: () => void;
  onBack: (to: Slot, reason: string) => void;
  onRefer: (to: Slot, reason: string) => void;
  onStop: () => void;
  onMessage: (t: string) => void;
  onAttach: (f: { name: string; dataUrl: string }) => void;
  onNewVersion: (name: string, url: string) => void;
}) {
  const { c } = props;
  const [to, setTo] = useState<Slot>("sales");
  const [reason, setReason] = useState("");
  const [text, setText] = useState("");
  const [zoom, setZoom] = useState(1);
  const [vi, setVi] = useState(-1);
  const [full, setFull] = useState(false);
  const act = canAct(props.role, c);
  const olds = c.versions ?? [];
  const shown = vi >= 0 && olds[vi] ? olds[vi] : { name: c.originalName, url: c.originalUrl };
  const shownUrl = shown.url;
  const shownName = shown.name;
  const canReplace = (props.role === "sales" || props.role === "admin") && !c.stopped && c.step !== "scale" && c.step !== "done";
  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
      <section className="rounded-2xl border border-line bg-card p-3">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-lg font-bold">{c.id}</h2>
            <p className="text-xs text-muted">{c.route === "export" ? "صادراتی" : "عادی"} — {caseStatus(c)} — {shownName}{vi >= 0 ? " (نسخه قدیمی)" : ""}</p>
          </div>
          <div className="no-print flex gap-2 text-xs">
            <button type="button" className="rounded bg-paper px-2 py-1" onClick={() => setZoom((z) => Math.min(2, z + 0.25))}>بزرگ</button>
            <button type="button" className="rounded bg-paper px-2 py-1" onClick={() => setZoom((z) => Math.max(0.6, z - 0.25))}>کوچک</button>
            <button type="button" className="rounded bg-paper px-2 py-1" onClick={() => setFull(true)}>تمام‌صفحه</button>
            <a className="rounded bg-paper px-2 py-1" href={shownUrl} download={shownName}>دانلود اصل</a>
          </div>
        </div>
        <div className="relative inline-block max-w-full overflow-auto bg-paper">
          {shownUrl.startsWith("data:application/pdf") ? (
            <iframe title="pdf" src={shownUrl} className="h-[70vh] w-full" />
          ) : (
            <img src={shownUrl} alt="تصویر اصلی حواله" style={{ width: `${zoom * 100}%`, maxWidth: "none" }} className="block" />
          )}
          <div className="pointer-events-none absolute inset-x-0 bottom-3 flex flex-wrap justify-center gap-2">
            {c.marks.filter((m) => !m.stale).map((m) =>
              m.method === "sign" && m.dataUrl ? (
                <img key={m.id} src={m.dataUrl} alt="" className="h-14 rounded bg-white/80" />
              ) : (
                <div key={m.id} className="stamp">
                  نمایشی
                  <b>{m.user}</b>
                  <span>{m.title}</span>
                  <span>{m.at}</span>
                </div>
              ),
            )}
          </div>
        </div>
        <div className="no-print mt-2 flex flex-wrap items-center gap-2 text-xs">
          <span>نسخه‌ها:</span>
          {olds.map((v, i) => (
            <button key={i} type="button" className={`rounded px-2 py-1 ${vi === i ? "bg-clay text-card" : "bg-paper"}`} onClick={() => setVi(i)} title={`${v.by} — ${v.at}`}>نسخه {i + 1}</button>
          ))}
          <button type="button" className={`rounded px-2 py-1 ${vi === -1 ? "bg-clay text-card" : "bg-paper"}`} onClick={() => setVi(-1)}>نسخه {olds.length + 1} (فعلی)</button>
          {canReplace && (
            <label className="cursor-pointer rounded bg-paper px-2 py-1">
              بارگذاری نسخه جدید
              <input
                type="file"
                accept="image/*,application/pdf"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (!f) return;
                  const reader = new FileReader();
                  reader.onload = () => {
                    props.onNewVersion(f.name, String(reader.result));
                    setVi(-1);
                  };
                  reader.readAsDataURL(f);
                  e.target.value = "";
                }}
              />
            </label>
          )}
        </div>
        <p className="mt-2 text-xs text-muted">فایل اصلی تغییر نمی‌کند. امضا و مهر فقط لایه نمایشی هستند.</p>
      </section>
      <aside className="space-y-3">
        <section className="rounded-2xl border border-line bg-card p-3 text-sm">
          <ol className="space-y-2">
            {pathOf(c).map((s) => {
              const fresh = c.marks.some((m) => m.slot === s && !m.stale);
              const stale = c.marks.some((m) => m.slot === s && m.stale);
              return (
                <li key={s} className="flex justify-between gap-2">
                  <span>{SLOT_LABEL[s]}</span>
                  <span className="text-xs text-muted">{c.step === s && !c.rejected ? "نوبت فعلی" : fresh ? "تأیید معتبر" : stale ? "نیاز به تأیید دوباره" : "مانده"}</span>
                </li>
              );
            })}
            <li className="flex justify-between"><span>باسکول و خروج</span><span className="text-xs text-muted">{c.step === "done" ? "خروج شد" : c.step === "scale" ? "آماده" : "بعد از تأییدها"}</span></li>
            <li className="flex justify-between"><span>بایگانی فروش</span><span className="text-xs text-muted">{c.step === "scale" || c.step === "done" ? "همان پرونده" : "بعد از تأیید مدیرعامل"}</span></li>
          </ol>
          {c.policyNote && <p className="mt-2 text-xs text-muted">{c.policyNote}</p>}
          {c.rejectReason && <p className="mt-2 text-bad">رد: {c.rejectReason}</p>}
          {act && (
            <div className="mt-3 flex flex-wrap gap-2">
              <button type="button" className="rounded-lg bg-ok px-3 py-2 text-xs text-card" onClick={() => props.onApprove("stamp")}>تأیید و مهر نمایشی</button>
              <button type="button" className="rounded-lg bg-bad-soft px-3 py-2 text-xs text-bad" onClick={props.onReject}>رد</button>
              <button type="button" className="rounded-lg bg-paper px-3 py-2 text-xs" onClick={props.onStop}>توقف</button>
            </div>
          )}
          {act && <SignaturePad onSave={(url) => props.onApprove("sign", url)} />}
        </section>
        {canReturn(props.role) && (
          <form
            className="space-y-2 rounded-2xl border border-line bg-card p-3"
            onSubmit={(e) => {
              e.preventDefault();
              if (!reason.trim()) return;
              props.onBack(to, reason.trim());
              setReason("");
            }}
          >
            <div className="text-sm font-semibold">برگشت یا ارجاع</div>
            <select value={to} onChange={(e) => setTo(e.target.value as Slot)} className="w-full rounded-lg border border-line px-2 py-2 text-sm">
              {pathOf(c).map((s) => (
                <option key={s} value={s}>{SLOT_LABEL[s]}</option>
              ))}
            </select>
            <input value={reason} onChange={(e) => setReason(e.target.value)} required placeholder="علت" className="w-full rounded-lg border border-line px-2 py-2 text-sm" />
            <div className="flex gap-2">
              <button className="rounded-lg bg-night px-3 py-2 text-xs text-card" type="submit">برگشت</button>
              <button className="rounded-lg bg-paper px-3 py-2 text-xs" type="button" onClick={() => reason.trim() && props.onRefer(to, reason.trim())}>ارجاع</button>
            </div>
          </form>
        )}
        <section className="rounded-2xl border border-line bg-card p-3 text-xs text-muted">
          {c.history.map((h, i) => (
            <p key={i} className="mb-1">{h.at} — {h.actor}: {h.action} {h.note}</p>
          ))}
          {c.exit && <p className="mt-2 text-ink">خروج: خالص {(c.exit.gross - c.exit.tare).toLocaleString("fa-IR")} کیلو — {c.exit.operator}</p>}
        </section>
        <section className="rounded-2xl border border-line bg-card p-3">
          {c.messages.map((m) => (
            <p key={m.id} className="mb-1 text-sm">{m.who}: {m.text}</p>
          ))}
          <form
            className="mt-2 flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              if (!text.trim()) return;
              props.onMessage(text.trim());
              setText("");
            }}
          >
            <input value={text} onChange={(e) => setText(e.target.value)} className="flex-1 rounded-lg border border-line px-2 py-2 text-sm" placeholder="پیام پرونده" />
            <button className="rounded-lg bg-clay px-3 text-sm text-card" type="submit">ارسال</button>
          </form>
          <input
            type="file"
            accept="image/*,.pdf"
            className="mt-2 text-xs"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (!f || f.size > 450_000) return;
              const reader = new FileReader();
              reader.onload = () => props.onAttach({ name: f.name, dataUrl: String(reader.result) });
              reader.readAsDataURL(f);
            }}
          />
        </section>
      </aside>
      {full && (
        <button type="button" className="fixed inset-0 z-40 grid place-items-center bg-black/80 p-4" onClick={() => setFull(false)}>
          <img src={c.originalUrl} alt="" className="max-h-full max-w-full" />
        </button>
      )}
    </div>
  );
}

function SignaturePad({ onSave }: { onSave: (url: string) => void }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const drawing = useRef(false);
  function pos(e: PointerEvent<HTMLCanvasElement>) {
    const canvas = ref.current!;
    const r = canvas.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * canvas.width, y: ((e.clientY - r.top) / r.height) * canvas.height };
  }
  return (
    <div className="mt-3">
      <p className="mb-1 text-xs text-muted">امضای دستی — فقط برای {`همین کاربر`}</p>
      <canvas
        ref={ref}
        width={520}
        height={140}
        className="w-full touch-none rounded-lg border border-line bg-white"
        onPointerDown={(e) => {
          drawing.current = true;
          const ctx = ref.current!.getContext("2d")!;
          const p = pos(e);
          ctx.beginPath();
          ctx.moveTo(p.x, p.y);
          ctx.lineWidth = 2;
          ctx.strokeStyle = "#1c1917";
        }}
        onPointerMove={(e) => {
          if (!drawing.current) return;
          const p = pos(e);
          const ctx = ref.current!.getContext("2d")!;
          ctx.lineTo(p.x, p.y);
          ctx.stroke();
        }}
        onPointerUp={() => {
          drawing.current = false;
        }}
      />
      <div className="mt-2 flex gap-2">
        <button type="button" className="rounded bg-paper px-2 py-1 text-xs" onClick={() => {
          const canvas = ref.current!;
          canvas.getContext("2d")!.clearRect(0, 0, canvas.width, canvas.height);
        }}>پاک کردن</button>
        <button type="button" className="rounded bg-clay px-2 py-1 text-xs text-card" onClick={() => onSave(ref.current!.toDataURL("image/png"))}>ثبت امضا</button>
      </div>
    </div>
  );
}

function ScaleBoard({
  rows,
  can,
  onSave,
}: {
  rows: CaseFile[];
  can: boolean;
  onSave: (id: string, exit: NonNullable<CaseFile["exit"]>) => void;
}) {
  const ready = rows.filter((r) => r.step === "scale");
  const [id, setId] = useState(ready[0]?.id ?? "");
  const [driver, setDriver] = useState("راننده نمونه");
  const [plate, setPlate] = useState("۱۲ ب ۳۲۱ ایران ۱۱");
  const [tare, setTare] = useState(8000);
  const [gross, setGross] = useState(24000);
  const [note, setNote] = useState("");
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      {can && (
        <form
          className="space-y-2 rounded-2xl border border-line bg-card p-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (!id) return;
            onSave(id, { driver, plate, enteredAt: nowStamp(), leftAt: nowStamp(), tare, gross, note, operator: "" });
          }}
        >
          <h2 className="font-semibold">ثبت خروج</h2>
          <p className="text-xs text-muted">اگر تأییدها کامل نباشد، خروج ثبت نمی‌شود.</p>
          <select value={id} onChange={(e) => setId(e.target.value)} className="w-full rounded-lg border border-line px-2 py-2 text-sm">
            {ready.map((r) => (
              <option key={r.id} value={r.id}>{r.id}</option>
            ))}
          </select>
          <input value={driver} onChange={(e) => setDriver(e.target.value)} className="w-full rounded-lg border border-line px-2 py-2 text-sm" placeholder="راننده" />
          <input value={plate} onChange={(e) => setPlate(e.target.value)} className="w-full rounded-lg border border-line px-2 py-2 text-sm" placeholder="خودرو" />
          <input type="number" value={tare} onChange={(e) => setTare(Number(e.target.value))} className="w-full rounded-lg border border-line px-2 py-2 text-sm" />
          <input type="number" value={gross} onChange={(e) => setGross(Number(e.target.value))} className="w-full rounded-lg border border-line px-2 py-2 text-sm" />
          <p className="text-sm">خالص: {(gross - tare).toLocaleString("fa-IR")} کیلوگرم</p>
          <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="مغایرت یا توضیح" className="w-full rounded-lg border border-line px-2 py-2 text-sm" />
          <button className="w-full rounded-lg bg-clay py-2 text-card" type="submit" disabled={!ready.length}>تأیید خروج</button>
        </form>
      )}
      <div className="rounded-2xl border border-line bg-card p-4 text-sm">
        {rows.map((r) => (
          <p key={r.id} className="border-b border-line py-2">{r.id} — {caseStatus(r)} {r.exit ? `خالص ${(r.exit.gross - r.exit.tare).toLocaleString("fa-IR")}` : ""}</p>
        ))}
      </div>
    </div>
  );
}

function exportCsv(rows: CaseFile[]) {
  const head = ["شناسه", "تاریخ ایجاد", "ایجادکننده", "نوع", "وضعیت", "راننده", "پلاک", "وزن خالص (کیلوگرم)", "ورود", "خروج", "توضیح"];
  const q = (v: unknown) => '"' + String(v ?? "").replace(/"/g, '""') + '"';
  const lines = rows.map((c) =>
    [c.id, c.createdAt, c.createdBy, c.route === "export" ? "صادراتی" : "عادی", caseStatus(c), c.exit?.driver, c.exit?.plate, c.exit ? c.exit.gross - c.exit.tare : "", c.exit?.enteredAt, c.exit?.leftAt, c.note].map(q).join(","),
  );
  const blob = new Blob(["\ufeff" + [head.map(q).join(","), ...lines].join("\r\n")], { type: "text/csv;charset=utf-8" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "kimia-ceram-report.csv";
  a.click();
  URL.revokeObjectURL(a.href);
}

function Reports({ cases }: { cases: CaseFile[] }) {
  const [kind, setKind] = useState("همه");
  const rows = cases.filter((c) => {
    if (kind === "همه") return true;
    if (kind === "صادراتی") return c.route === "export";
    if (kind === "عادی") return c.route === "normal";
    return caseStatus(c).includes(kind);
  });
  return (
    <div>
      <div className="mb-3 flex flex-wrap gap-2">
        {["همه", "عادی", "صادراتی", "رد", "برگشت", "خروج"].map((k) => (
          <button key={k} type="button" className={`rounded-full px-3 py-1 text-sm ${kind === k ? "bg-clay text-card" : "bg-card"}`} onClick={() => setKind(k)}>{k}</button>
        ))}
      </div>
      <button type="button" className="mb-3 rounded-full bg-clay px-4 py-1 text-sm text-card" onClick={() => exportCsv(rows)}>خروجی Excel ({rows.length} پرونده)</button>
      <List rows={rows} onOpen={() => undefined} />
    </div>
  );
}

function StaffTable({ staff, onToggle }: { staff: DemoState["staff"]; onToggle: (id: string) => void }) {
  return (
    <div className="overflow-x-auto rounded-2xl border border-line bg-card text-sm">
      <table className="w-full">
        <tbody>
          {staff.map((s) => (
            <tr key={s.id} className="border-t border-line">
              <td className="px-3 py-2">{s.name}</td>
              <td className="px-3 py-2">{s.title}</td>
              <td className="px-3 py-2">{s.username}</td>
              <td className="px-3 py-2">{s.active ? "فعال" : "غیرفعال / در انتظار تأیید"}</td>
              <td className="px-3 py-2"><button type="button" className="text-clay" onClick={() => onToggle(s.id)}>تغییر وضعیت</button></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function PolicyEditor({ policy, onChange }: { policy: DemoState["policy"]; onChange: (p: DemoState["policy"]) => void }) {
  function row(label: string, key: "normal" | "export") {
    const v = policy[key];
    return (
      <div className="rounded-2xl border border-line bg-card p-4">
        <h3 className="mb-2 font-semibold">{label}</h3>
        <label className="mb-2 flex gap-2 text-sm"><input type="checkbox" checked={v.accountant} onChange={(e) => onChange({ ...policy, [key]: { ...v, accountant: e.target.checked } })} /> حسابدار</label>
        <label className="flex gap-2 text-sm"><input type="checkbox" checked={v.finance} onChange={(e) => onChange({ ...policy, [key]: { ...v, finance: e.target.checked } })} /> مدیر مالی</label>
      </div>
    );
  }
  return (
    <div className="grid gap-3 md:grid-cols-2">
      {row("حواله عادی", "normal")}
      {row("حواله صادراتی", "export")}
      <p className="text-xs text-muted md:col-span-2">چهار حالت با روشن و خاموش کردن این دو گزینه ساخته می‌شود. پرونده‌های قبلی مسیر خودشان را نگه می‌دارند.</p>
    </div>
  );
}
