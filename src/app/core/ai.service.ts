import { Injectable, computed, inject, signal } from '@angular/core';
import { Preferences } from '@capacitor/preferences';
import { ApiService } from './api.service';
import { AuthService } from './auth.service';
import { FamilyService } from './family.service';

export type Lang = 'en' | 'ta';
export interface QuizQuestion { question: string; options: string[]; answerIndex: number; explanation: string; }
export interface PuzzleWord { word: string; hint: string; }
export interface LeaderRow { rank: number; name: string; points: number; games: number; me: boolean; }
export interface Leaderboard { className?: string; classId?: string; week: string; top: LeaderRow[]; me: LeaderRow | null; players: number; }
export type TeacherTool = 'notice' | 'homework' | 'worksheet' | 'lesson' | 'remarks' | 'message';
export interface BriefPerson { name: string; class?: string; [k: string]: any; }
export interface SchoolBrief { facts: Record<string, any>; lists: Record<string, BriefPerson[]>; summary: string | null; aiError?: string | null; generatedAt: string; cached?: boolean; }
export type ParentTool = 'leave' | 'study' | 'teacher';
export interface ToolResult { tool: TeacherTool | ParentTool; reason?: string; letter?: string; text: string; title?: string; body?: string; remarks?: string[]; }

/** Remembers what this phone already showed, so "Play again" never repeats questions or words. */
async function seen(key: string): Promise<string[]> {
  try { return JSON.parse((await Preferences.get({ key: 'seen:' + key })).value || '[]'); } catch { return []; }
}
async function addSeen(key: string, items: string[]) {
  const list = [...(await seen(key)), ...items].slice(-60);
  await Preferences.set({ key: 'seen:' + key, value: JSON.stringify(list) });
}

/** Thin client for the backend AI module plus the user's language choice. */
@Injectable({ providedIn: 'root' })
export class AiService {
  private api = inject(ApiService);
  private auth = inject(AuthService);

  /** True when the school's plan includes the AI module. */
  readonly enabled = computed(() => this.auth.modules().has('AI_ASSISTANT'));
  readonly lang = signal<Lang>('en');
  readonly usage = signal<{ used: number; limit: number } | null>(null);

  constructor() {
    Preferences.get({ key: 'ai_lang' }).then((r) => { if (r.value === 'ta' || r.value === 'en') this.lang.set(r.value); });
  }

  async setLang(l: Lang) {
    this.lang.set(l);
    await Preferences.set({ key: 'ai_lang', value: l });
  }

  private track<T extends { usage?: { used: number; limit: number } }>(d: T): T {
    if (d?.usage) this.usage.set(d.usage);
    return d;
  }

  async chat(message: string, history: { role: 'user' | 'assistant'; content: string }[], childId?: string): Promise<string> {
    const r = await this.api.post('/school/ai/chat', { message, history, childId, language: this.lang() === 'ta' ? 'ta' : undefined });
    return this.track(r.data).reply;
  }

  async homeworkHelp(question: string, homeworkId?: string, childId?: string): Promise<string> {
    const r = await this.api.post('/school/ai/homework-help', { question, homeworkId, childId });
    return this.track(r.data).reply;
  }

  async translate(text: string, target: 'ta' | 'en' | 'hi'): Promise<string> {
    const r = await this.api.post('/school/ai/translate', { text, target });
    return this.track(r.data).translation;
  }

  async dailySummary(childId?: string, refresh = false): Promise<string> {
    const r = await this.api.request('/school/ai/daily-summary', { query: { childId, language: this.lang(), refresh: refresh ? 1 : undefined } });
    return r.data.summary;
  }

  async quiz(subject: string, topic: string, count: number, childId?: string): Promise<{ questions: QuizQuestion[]; level: string }> {
    const key = `${this.auth.user()?.id}:q:${subject}:${topic}`.toLowerCase();
    const avoid = (await seen(key)).slice(-30);
    const r = await this.api.post('/school/ai/quiz', { subject, topic, count, childId, avoid });
    await addSeen(key, (r.data.questions || []).map((q: QuizQuestion) => q.question));
    return this.track(r.data);
  }

  async wordPuzzle(topic: string, childId?: string): Promise<{ words: PuzzleWord[]; level: string }> {
    const key = `${this.auth.user()?.id}:w:${topic}`.toLowerCase();
    const avoid = (await seen(key)).slice(-40);
    const r = await this.api.post('/school/ai/word-puzzle', { topic, count: 6, childId, avoid });
    await addSeen(key, (r.data.words || []).map((w: PuzzleWord) => w.word));
    return this.track(r.data);
  }

  async weeklyReport(childId?: string, language: Lang = 'en', refresh = false): Promise<{ report: string; student: string; className?: string; generatedOn: string }> {
    const r = await this.api.request('/school/ai/weekly-report', { query: { childId, language, refresh: refresh ? 1 : undefined } });
    return r.data;
  }

  async teacherTool(tool: TeacherTool, input: { details: string; subject?: string; level?: string; audience?: string; language?: string }): Promise<ToolResult> {
    const r = await this.api.post('/school/ai/teacher-tool', { tool, ...input });
    return this.track(r.data);
  }

  async schoolBrief(language: Lang = 'en', refresh = false): Promise<SchoolBrief> {
    const r = await this.api.request('/school/ai/school-brief', { query: { language, refresh: refresh ? 1 : undefined } });
    return r.data;
  }

  async parentTool(tool: ParentTool, input: { details: string; childId?: string; language?: string }): Promise<ToolResult> {
    const r = await this.api.post('/school/ai/parent-tool', { tool, ...input });
    return this.track(r.data);
  }

  async leaderboard(q: { childId?: string; classId?: string } = {}): Promise<Leaderboard> {
    const r = await this.api.request('/school/games/leaderboard', { query: q });
    return r.data;
  }

  async loadUsage() {
    try {
      const r = await this.api.request('/school/ai/usage');
      this.usage.set(r.data);
    } catch { /* AI not enabled */ }
  }
}

/** Learning points and daily streak, kept on the phone per user. */
@Injectable({ providedIn: 'root' })
export class RewardsService {
  private auth = inject(AuthService);
  private api = inject(ApiService);
  private family = inject(FamilyService);
  /** Points added to the class leaderboard by the last game (null = not ranked / offline). */
  readonly lastSync = signal<{ added: number; capped: boolean } | null>(null);
  readonly points = signal(0);
  readonly streak = signal(0);
  readonly best = signal<Record<string, number>>({});
  private key = () => `rewards:${this.auth.user()?.id || 'guest'}`;

  async load() {
    const v = (await Preferences.get({ key: this.key() })).value;
    const d = v ? JSON.parse(v) : {};
    this.points.set(d.points || 0);
    this.best.set(d.best || {});
    const today = new Date().toDateString(), yesterday = new Date(Date.now() - 864e5).toDateString();
    this.streak.set(d.lastDay === today || d.lastDay === yesterday ? d.streak || 0 : 0);
  }

  /** True if this game was already finished today (used for the once-a-day bonus). */
  async playedToday(game: string): Promise<boolean> {
    const v = (await Preferences.get({ key: this.key() })).value;
    const d = v ? JSON.parse(v) : {};
    return d.daily?.[game] === new Date().toDateString();
  }

  /** Adds points for a finished game and keeps the daily streak going. */
  async award(game: string, score: number) {
    const v = (await Preferences.get({ key: this.key() })).value;
    const d = v ? JSON.parse(v) : {};
    const today = new Date().toDateString(), yesterday = new Date(Date.now() - 864e5).toDateString();
    d.streak = d.lastDay === today ? d.streak || 1 : d.lastDay === yesterday ? (d.streak || 0) + 1 : 1;
    d.lastDay = today;
    d.points = (d.points || 0) + score;
    d.best = { ...(d.best || {}), [game]: Math.max(d.best?.[game] || 0, score) };
    d.daily = { ...(d.daily || {}), [game]: today };
    await Preferences.set({ key: this.key(), value: JSON.stringify(d) });
    this.points.set(d.points);
    this.streak.set(d.streak);
    this.best.set(d.best);
    // Class leaderboard (parents / students only). Offline or failed: the local points still count.
    this.lastSync.set(null);
    if (this.family.isFamily() && score > 0) {
      this.api.post('/school/games/score', { game, points: Math.min(200, Math.round(score)), childId: this.family.selected()?._id })
        .then((r) => this.lastSync.set(r.data?.saved ? { added: r.data.added, capped: r.data.capped } : null)).catch(() => undefined);
    }
  }
}
