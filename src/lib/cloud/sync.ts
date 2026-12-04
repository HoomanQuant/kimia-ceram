import type { CaseFile, DemoState, Role, Staff } from "@/lib/demo/model";
import { sb } from "./client";

const BUCKET = "case-files";
const PFX = "sbfile:";
const signedToPath = new Map<string, string>(); // لینک موقت → مسیر در Storage
const uploaded = new Map<string, string>(); // data URL → مسیر (برای آپلود دوباره نکردن)
const client = () => sb!;

type Notice = DemoState["notices"][number];
type Policy = DemoState["policy"];

// ───────── پروفایل‌ها ─────────
type ProfileRow = { id: string; name: string; personnel: string; title: string; unit: string; username: string; role: string; active: boolean };
export const mapProfile = (r: ProfileRow): Staff => ({
  id: r.id, name: r.name, personnel: r.personnel, title: r.title, unit: r.unit,
  username: r.username, password: "", role: r.role as Role, active: r.active,
});
export async function fetchProfiles(): Promise<Staff[]> {
  const { data, error } = await client().from("profiles").select("*").order("created_at");
  if (error) throw error;
  return (data as ProfileRow[]).map(mapProfile);
}
export async function setActive(id: string, active: boolean) {
  const { error } = await client().from("profiles").update({ active }).eq("id", id);
  if (error) throw error;
}

// ───────── فایل‌ها ─────────
function mapFiles(c: CaseFile, f: (s: string) => string): CaseFile {
  return {
    ...c,
    originalUrl: c.originalUrl ? f(c.originalUrl) : c.originalUrl,
    versions: c.versions?.map((v) => ({ ...v, url: f(v.url) })),
    attachments: c.attachments?.map((a) => ({ ...a, dataUrl: f(a.dataUrl) })),
  };
}

export async function localize(cases: CaseFile[]): Promise<CaseFile[]> {
  const paths = new Set<string>();
  cases.forEach((c) => mapFiles(c, (s) => (s.startsWith(PFX) && paths.add(s.slice(PFX.length)), s)));
  const urls = new Map<string, string>();
  if (paths.size) {
    const { data } = await client().storage.from(BUCKET).createSignedUrls([...paths], 60 * 60 * 24 * 7);
    data?.forEach((d) => d.path && d.signedUrl && urls.set(d.path, d.signedUrl));
  }
  return cases.map((c) =>
    mapFiles(c, (s) => {
      if (!s.startsWith(PFX)) return s;
      const p = s.slice(PFX.length);
      const u = urls.get(p);
      if (!u) return s;
      signedToPath.set(u, p);
      return u;
    }),
  );
}

async function upload(dataUrl: string, caseId: string): Promise<string> {
  const hit = uploaded.get(dataUrl);
  if (hit) return hit;
  const blob = await (await fetch(dataUrl)).blob();
  const path = `${caseId.replace(/[^A-Za-z0-9_-]/g, "_")}/${crypto.randomUUID()}`;
  const { error } = await client().storage.from(BUCKET).upload(path, blob, { contentType: blob.type || "application/octet-stream" });
  if (error) throw error;
  uploaded.set(dataUrl, path);
  return path;
}

async function toStored(c: CaseFile): Promise<CaseFile> {
  const refs = new Map<string, string>();
  const todo: string[] = [];
  mapFiles(c, (s) => (s.startsWith("data:") && todo.push(s), s));
  for (const s of new Set(todo)) refs.set(s, PFX + (await upload(s, c.id)));
  return mapFiles(c, (s) => refs.get(s) ?? (signedToPath.has(s) ? PFX + signedToPath.get(s) : s));
}

// ───────── خواندن ─────────
export async function fetchCases(): Promise<CaseFile[]> {
  const { data, error } = await client().from("cases").select("data").order("created_at", { ascending: false });
  if (error) throw error;
  return localize(data.map((r) => r.data as CaseFile));
}
export async function fetchNotices(): Promise<Notice[]> {
  const { data, error } = await client().from("notices").select("data").order("created_at", { ascending: false });
  if (error) throw error;
  return data.map((r) => r.data as Notice);
}
export async function fetchPolicy(): Promise<Policy | null> {
  const { data, error } = await client().from("app_settings").select("data").eq("key", "policy").maybeSingle();
  if (error) throw error;
  return (data?.data as Policy) ?? null;
}

// ───────── نوشتن ─────────
export async function upsertCases(cases: CaseFile[], uid: string) {
  const rows = [];
  for (const c of cases) rows.push({ id: c.id, data: await toStored(c), updated_by: uid, updated_at: new Date().toISOString() });
  const { error } = await client().from("cases").upsert(rows);
  if (error) throw error;
}
export async function upsertNotices(ns: Notice[], uid: string) {
  const { error } = await client().from("notices").upsert(ns.map((n) => ({ id: n.id, data: n, updated_by: uid })));
  if (error) throw error;
}
export async function upsertPolicy(p: Policy, uid: string) {
  const { error } = await client().from("app_settings").upsert({ key: "policy", data: p, updated_by: uid, updated_at: new Date().toISOString() });
  if (error) throw error;
}
