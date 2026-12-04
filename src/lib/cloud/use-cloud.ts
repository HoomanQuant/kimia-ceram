import { useCallback, useEffect, useRef, useState, type Dispatch, type SetStateAction } from "react";
import type { CaseFile, DemoState } from "@/lib/demo/model";
import type { RealtimeChannel } from "@supabase/supabase-js";
import { cloudEnabled, emailOf, sb } from "./client";
import { fetchCases, fetchNotices, fetchPolicy, fetchProfiles, localize, setActive, upsertCases, upsertNotices, upsertPolicy } from "./sync";
import type { SignupInput } from "@/lib/demo/accounts";

type Notice = DemoState["notices"][number];
type Result = { error?: string; info?: string };

export function useCloud(data: DemoState, setData: Dispatch<SetStateAction<DemoState>>) {
  const [ready, setReady] = useState(!cloudEnabled);
  const [syncError, setSyncError] = useState(false);
  const latest = useRef(data);
  latest.current = data;
  const uid = useRef<string | null>(null);
  const channel = useRef<RealtimeChannel | null>(null);
  const timer = useRef<number | undefined>(undefined);
  const running = useRef(false);
  const dirty = useRef(false);
  // آخرین وضعیتی که با سرور هم‌گام است؛ برای تشخیص تغییرات محلی
  const last = useRef({ cases: new Map<string, string>(), notices: new Map<string, string>(), policy: "", active: new Map<string, boolean>() });

  const resetLocal = useCallback(() => {
    uid.current = null;
    last.current = { cases: new Map(), notices: new Map(), policy: "", active: new Map() };
    setData((d) => ({ ...d, session: null, staff: [], cases: [], notices: [] }));
  }, [setData]);

  const unsubscribe = useCallback(() => {
    if (channel.current) void sb!.removeChannel(channel.current);
    channel.current = null;
  }, []);

  const subscribe = useCallback(() => {
    unsubscribe();
    const ch = sb!.channel("kimia-live");
    ch.on("postgres_changes", { event: "*", schema: "public", table: "cases" }, async (p) => {
      const row = p.new as { updated_by?: string; data?: CaseFile };
      if (p.eventType === "DELETE" || !row.data || row.updated_by === uid.current) return;
      const [c] = await localize([row.data]);
      last.current.cases.set(c.id, JSON.stringify(c));
      setData((d) => ({ ...d, cases: d.cases.some((x) => x.id === c.id) ? d.cases.map((x) => (x.id === c.id ? c : x)) : [c, ...d.cases] }));
    });
    ch.on("postgres_changes", { event: "*", schema: "public", table: "notices" }, (p) => {
      const row = p.new as { updated_by?: string; data?: Notice };
      if (p.eventType === "DELETE" || !row.data || row.updated_by === uid.current) return;
      const n = row.data;
      last.current.notices.set(n.id, JSON.stringify(n));
      setData((d) => ({ ...d, notices: d.notices.some((x) => x.id === n.id) ? d.notices.map((x) => (x.id === n.id ? n : x)) : [n, ...d.notices] }));
    });
    ch.on("postgres_changes", { event: "*", schema: "public", table: "app_settings" }, (p) => {
      const row = p.new as { updated_by?: string; key?: string; data?: DemoState["policy"] };
      if (row.key !== "policy" || !row.data || row.updated_by === uid.current) return;
      last.current.policy = JSON.stringify(row.data);
      setData((d) => ({ ...d, policy: row.data! }));
    });
    ch.on("postgres_changes", { event: "*", schema: "public", table: "profiles" }, async () => {
      try {
        const staff = await fetchProfiles();
        last.current.active = new Map(staff.map((s) => [s.id, s.active]));
        const me = staff.find((s) => s.id === uid.current);
        if (!me || !me.active) { unsubscribe(); await sb!.auth.signOut(); resetLocal(); return; }
        setData((d) => ({ ...d, staff }));
      } catch { /* بعداً دوباره */ }
    });
    ch.subscribe();
    channel.current = ch;
  }, [resetLocal, setData, unsubscribe]);

  /** همه داده‌ها را از سرور می‌خواند. "pending" یعنی حساب هنوز تأیید نشده. */
  const loadAll = useCallback(async (id: string): Promise<"ok" | "pending"> => {
    const staff = await fetchProfiles();
    const me = staff.find((s) => s.id === id);
    if (!me || !me.active) return "pending";
    const [cases, notices, policy] = await Promise.all([fetchCases(), fetchNotices(), fetchPolicy()]);
    last.current = {
      cases: new Map(cases.map((c) => [c.id, JSON.stringify(c)])),
      notices: new Map(notices.map((n) => [n.id, JSON.stringify(n)])),
      policy: policy ? JSON.stringify(policy) : "",
      active: new Map(staff.map((s) => [s.id, s.active])),
    };
    uid.current = id;
    setData((d) => ({ ...d, session: id, staff, cases, notices, policy: policy ?? d.policy }));
    subscribe();
    return "ok";
  }, [setData, subscribe]);

  // بازیابی نشست قبلی
  useEffect(() => {
    if (!cloudEnabled) return;
    let alive = true;
    (async () => {
      try {
        const { data: s } = await sb!.auth.getSession();
        if (s.session && (await loadAll(s.session.user.id)) === "pending") await sb!.auth.signOut();
      } catch { /* آفلاین → صفحه ورود */ }
      if (alive) setReady(true);
    })();
    const { data: sub } = sb!.auth.onAuthStateChange((ev) => {
      if (ev === "SIGNED_OUT" && uid.current) { unsubscribe(); resetLocal(); }
    });
    return () => { alive = false; sub.subscription.unsubscribe(); unsubscribe(); };
  }, [loadAll, resetLocal, unsubscribe]);

  // ارسال تغییرات محلی به سرور
  const pushDiff = useCallback(async () => {
    const id = uid.current;
    if (!id) return;
    const d = latest.current, L = last.current;
    const cs = d.cases.map((c) => [c, JSON.stringify(c)] as const).filter(([c, j]) => L.cases.get(c.id) !== j);
    if (cs.length) { await upsertCases(cs.map(([c]) => c), id); cs.forEach(([c, j]) => L.cases.set(c.id, j)); }
    const ns = d.notices.map((n) => [n, JSON.stringify(n)] as const).filter(([n, j]) => L.notices.get(n.id) !== j);
    if (ns.length) { await upsertNotices(ns.map(([n]) => n), id); ns.forEach(([n, j]) => L.notices.set(n.id, j)); }
    const pj = JSON.stringify(d.policy);
    if (pj !== L.policy) { await upsertPolicy(d.policy, id); L.policy = pj; }
    for (const s of d.staff) {
      if (L.active.has(s.id) && L.active.get(s.id) !== s.active) { await setActive(s.id, s.active); L.active.set(s.id, s.active); }
    }
  }, []);

  const flush = useCallback(async () => {
    if (running.current) { dirty.current = true; return; }
    running.current = true;
    try {
      do { dirty.current = false; await pushDiff(); } while (dirty.current);
      setSyncError(false);
    } catch (e) {
      console.error("sync failed", e);
      setSyncError(true);
    } finally {
      running.current = false;
    }
  }, [pushDiff]);

  useEffect(() => {
    if (!cloudEnabled || !uid.current) return;
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => void flush(), 350);
  }, [data, flush]);

  // اگر ارسال شکست خورد، با برگشت اینترنت دوباره تلاش شود
  useEffect(() => {
    if (!cloudEnabled) return;
    const on = () => void flush();
    window.addEventListener("online", on);
    return () => window.removeEventListener("online", on);
  }, [flush]);

  const login = useCallback(async (username: string, password: string): Promise<Result> => {
    try {
      const { data: r, error } = await sb!.auth.signInWithPassword({ email: emailOf(username), password });
      if (error || !r.user) return { error: "نام کاربری یا رمز اشتباه است" };
      if ((await loadAll(r.user.id)) === "pending") {
        await sb!.auth.signOut();
        return { error: "حساب شما هنوز توسط مدیر سیستم تأیید نشده است." };
      }
      return {};
    } catch {
      return { error: "ارتباط با سرور برقرار نشد" };
    }
  }, [loadAll]);

  const signup = useCallback(async (i: SignupInput): Promise<Result> => {
    try {
      const { data: r, error } = await sb!.auth.signUp({
        email: emailOf(i.username),
        password: i.password,
        options: { data: { name: i.name.trim(), username: i.username.trim().toLowerCase(), role: i.role } },
      });
      if (error) return { error: /registered|already|exists/i.test(error.message) ? "این نام کاربری قبلاً ثبت شده است." : "ثبت‌نام انجام نشد: " + error.message };
      if (!r.session || !r.user) return { error: "ورود خودکار ممکن نیست؛ در Supabase گزینه Confirm email باید خاموش باشد." };
      if ((await loadAll(r.user.id)) === "pending") {
        await sb!.auth.signOut();
        return { info: "ثبت‌نام انجام شد. پس از تأیید مدیر سیستم می‌توانید وارد شوید." };
      }
      return {};
    } catch {
      return { error: "ارتباط با سرور برقرار نشد" };
    }
  }, [loadAll]);

  const logout = useCallback(async () => {
    unsubscribe();
    uid.current = null;
    await sb!.auth.signOut();
    resetLocal();
  }, [resetLocal, unsubscribe]);

  return { ready, syncError, login, signup, logout };
}
