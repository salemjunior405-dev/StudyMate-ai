/**
 * Tests d'isolation des données contre un Supabase local (`npx supabase start`).
 * Vérifie que la RLS empêche tout accès aux données d'un autre étudiant
 * et que l'étudiant ne peut ni se passer Premium ni contourner son quota.
 */
import { describe, it, expect, beforeAll } from "vitest";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import fs from "node:fs";

const SB_URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "http://127.0.0.1:54321";
const ANON = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
const SERVICE = process.env.SUPABASE_SERVICE_ROLE_KEY!;
const run = Date.now();

async function newStudent(name: string) {
  const c = createClient(SB_URL, ANON, { auth: { persistSession: false } });
  const { data, error } = await c.auth.signUp({ email: `${name}-${run}@test.local`, password: "motdepasse-123" });
  if (error) throw error;
  return { c, id: data.user!.id };
}

let alice: { c: SupabaseClient; id: string };
let bob: { c: SupabaseClient; id: string };
let aliceCourse: string;

beforeAll(async () => {
  alice = await newStudent("alice");
  bob = await newStudent("bob");
  const { data, error } = await alice.c.from("courses").insert({ title: "Cours d'Alice", source_type: "text", content: "Contenu privé d'Alice." }).select("id").single();
  if (error) throw error;
  aliceCourse = data.id;
});

describe("isolation entre étudiants (RLS)", () => {
  it("le profil est créé automatiquement en offre gratuite", async () => {
    const { data } = await alice.c.from("profiles").select("plan").single();
    expect(data?.plan).toBe("free");
  });
  it("Bob ne voit pas les cours d'Alice", async () => {
    const { data } = await bob.c.from("courses").select("*");
    expect(data).toEqual([]);
    const { data: one } = await bob.c.from("courses").select("*").eq("id", aliceCourse).maybeSingle();
    expect(one).toBeNull();
  });
  it("Bob ne peut ni modifier ni supprimer le cours d'Alice", async () => {
    await bob.c.from("courses").update({ title: "piraté" }).eq("id", aliceCourse);
    await bob.c.from("courses").delete().eq("id", aliceCourse);
    const { data } = await alice.c.from("courses").select("title").eq("id", aliceCourse).single();
    expect(data?.title).toBe("Cours d'Alice");
  });
  it("Bob ne peut pas créer un cours au nom d'Alice", async () => {
    const { error } = await bob.c.from("courses").insert({ user_id: alice.id, title: "x", source_type: "text", content: "x" });
    expect(error).not.toBeNull();
  });
  it("Bob ne peut pas rattacher un résumé ou un quiz au cours d'Alice", async () => {
    const s = await bob.c.from("summaries").insert({ user_id: bob.id, course_id: aliceCourse, study_level: "licence", content: {} });
    expect(s.error).not.toBeNull();
    const q = await bob.c.from("quizzes").insert({ user_id: bob.id, course_id: aliceCourse, questions: [] });
    expect(q.error).not.toBeNull();
  });
  it("un visiteur non connecté ne lit rien", async () => {
    const anon = createClient(SB_URL, ANON, { auth: { persistSession: false } });
    const { data } = await anon.from("courses").select("*");
    expect(data ?? []).toEqual([]);
  });
});

describe("offre et quotas inviolables côté client", () => {
  it("l'étudiant ne peut pas se passer Premium", async () => {
    const { error } = await alice.c.from("profiles").update({ plan: "premium" }).eq("id", alice.id);
    expect(error).not.toBeNull();
    const { data } = await alice.c.from("profiles").select("plan").single();
    expect(data?.plan).toBe("free");
  });
  it("l'étudiant peut modifier son nom et son niveau", async () => {
    const { error } = await alice.c.from("profiles").update({ full_name: "Alice", study_level: "master" }).eq("id", alice.id);
    expect(error).toBeNull();
  });
  it("l'étudiant ne peut ni écrire ni effacer sa consommation IA, ni appeler la fonction de quota", async () => {
    const ins = await alice.c.from("ai_usage").insert({ user_id: alice.id, kind: "summary" });
    expect(ins.error).not.toBeNull();
    const rpc = await alice.c.rpc("consume_ai_credit", { p_user: alice.id, p_kind: "summary", p_limit: 1000 });
    expect(rpc.error).not.toBeNull();
  });
  it("la fonction de quota (backend) bloque au-delà de la limite, même en parallèle", async () => {
    const admin = createClient(SB_URL, SERVICE, { auth: { persistSession: false } });
    const results = await Promise.all(
      Array.from({ length: 8 }, () => admin.rpc("consume_ai_credit", { p_user: bob.id, p_kind: "quiz", p_limit: 5 })),
    );
    const granted = results.filter((r) => r.data !== null).length;
    expect(granted).toBe(5);
    // Bob voit sa consommation mais ne peut pas l'effacer
    await bob.c.from("ai_usage").delete().eq("user_id", bob.id);
    const { count } = await bob.c.from("ai_usage").select("id", { count: "exact", head: true });
    expect(count).toBe(5);
  });
});

describe("stockage des PDF", () => {
  const pdf = fs.readFileSync(new URL("./fixtures/cours-texte.pdf", import.meta.url));
  it("l'étudiant peut déposer dans son dossier mais pas dans celui d'un autre", async () => {
    const own = await alice.c.storage.from("course-pdfs").upload(`${alice.id}/a.pdf`, pdf, { contentType: "application/pdf" });
    expect(own.error).toBeNull();
    const other = await bob.c.storage.from("course-pdfs").upload(`${alice.id}/b.pdf`, pdf, { contentType: "application/pdf" });
    expect(other.error).not.toBeNull();
  });
  it("Bob ne peut pas télécharger le PDF d'Alice", async () => {
    const { data } = await bob.c.storage.from("course-pdfs").download(`${alice.id}/a.pdf`);
    expect(data).toBeNull();
  });
  it("seuls les PDF sont acceptés", async () => {
    const r = await alice.c.storage.from("course-pdfs").upload(`${alice.id}/x.html`, "<script>", { contentType: "text/html" });
    expect(r.error).not.toBeNull();
  });
});
