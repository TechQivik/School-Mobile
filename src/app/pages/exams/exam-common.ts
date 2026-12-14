import { ApiService } from '../../core/api.service';

export interface ExamOpt { _id: string; name: string; className: string; published?: boolean; classId?: string; }
/** Exams with class names, newest first. */
export async function loadExams(api: ApiService): Promise<ExamOpt[]> {
  const [e, c] = await Promise.all([api.get('/school/exams', { limit: 100 }), api.get('/school/classes', { limit: 100 })]);
  const cls = new Map((c.data.items || []).map((x: any) => [x._id, `${x.name}${x.section ? ' ' + x.section : ''}`]));
  return (e.data.items || []).map((x: any) => ({ ...x, className: cls.get(x.classId) || '' }))
    .sort((a: any, b: any) => String(b.startDate || b.createdAt).localeCompare(String(a.startDate || a.createdAt)));
}
export const examStyles = `
  .pick { display: flex; gap: 8px; overflow-x: auto; padding: 2px 0 10px; }
  .chip { flex: none; border: 1px solid var(--tq-border); background: #fff; border-radius: 999px; padding: 8px 14px; font: inherit; font-size: 13.5px; font-weight: 650; color: #475569; }
  .chip.on { background: var(--tq-primary, #1447e6); border-color: transparent; color: #fff; }
  .chip small { opacity: .75; margin-left: 4px; font-weight: 500; }
  select.sel { width: 100%; height: 46px; border-radius: 14px; border: 1px solid var(--tq-border); background: #fff; padding: 0 12px; font: inherit; font-size: 15px; }
  .bar { display: flex; gap: 8px; align-items: center; justify-content: space-between; margin: 6px 0 10px; font-size: 13px; color: var(--tq-muted); }
  .warn { background: #fff7e6; color: #92400e; border-radius: 12px; padding: 10px 12px; font-size: 13.5px; margin-bottom: 10px; }
  .err { background: #fff1f2; color: #be123c; border-radius: 12px; padding: 10px 12px; font-size: 13.5px; margin: 8px 0; }
  .ok { background: #ecfdf3; color: #15803d; border-radius: 12px; padding: 10px 12px; font-size: 13.5px; margin: 8px 0; }
  .pill { font-size: 11.5px; font-weight: 700; padding: 3px 8px; border-radius: 999px; background: #eef2ff; color: #4338ca; }
  .pill.pass { background: #ecfdf3; color: #15803d; } .pill.fail { background: #fff1f2; color: #be123c; } .pill.pend { background: #fff7e6; color: #b45309; }
  .btn { display: flex; align-items: center; justify-content: center; gap: 6px; width: 100%; height: 48px; border: 0; border-radius: 14px; font: inherit; font-weight: 750; font-size: 15px; color: #fff; background: linear-gradient(135deg, #1447e6, #7c3aed); margin-top: 10px; }
  .btn.alt { background: #fff; color: #1447e6; border: 1.5px solid #c7d7fe; }
  .btn:disabled { opacity: .55; }
`;
