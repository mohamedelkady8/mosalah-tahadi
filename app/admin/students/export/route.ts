import { PassThrough, Readable } from 'node:stream';
import ExcelJS from 'exceljs';
import { splitContact } from '@/lib/auth/identifier';
import { getCatalog, getSession, gradeName, trackName } from '@/lib/data';
import { cairoDayKey, cairoWallClock } from '@/lib/format';
import { ROLE_LABELS } from '@/lib/roles';
import { describeFilters, parseStudentFilters, rpcArgs, type StudentRow } from '@/lib/student-filters';
import { createClient } from '@/lib/supabase/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 300;

const CHUNK = 1000;
const AHEAD = 3;
const WINE = 'FF6E1F2E';
const CREAM = 'FFFFF6E8';

const COLUMNS: Partial<ExcelJS.Column>[] = [
  { header: 'الاسم', key: 'name', width: 30 },
  { header: 'الموبايل', key: 'phone', width: 16 },
  { header: 'الإيميل', key: 'email', width: 30 },
  { header: 'المرحلة', key: 'grade', width: 18 },
  { header: 'الشعبة', key: 'track', width: 14 },
  { header: 'النوع', key: 'role', width: 9 },
  { header: 'النقط', key: 'points', width: 10, style: { numFmt: '#,##0' } },
  { header: 'المحاولات', key: 'attempts', width: 11, style: { numFmt: '#,##0' } },
  { header: 'ألعاب مختلفة', key: 'games', width: 13, style: { numFmt: '#,##0' } },
  { header: 'آخر لعب', key: 'lastPlayed', width: 18, style: { numFmt: 'yyyy-mm-dd hh:mm' } },
  { header: 'اتسجّل', key: 'joined', width: 18, style: { numFmt: 'yyyy-mm-dd hh:mm' } },
];

function styleHeader(row: ExcelJS.Row) {
  row.height = 22;
  row.eachCell((cell) => {
    cell.font = { bold: true, color: { argb: CREAM } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: WINE } };
    cell.alignment = { vertical: 'middle', horizontal: 'center' };
  });
}

export async function GET(request: Request) {
  const { profile } = await getSession();
  if (profile?.role !== 'admin') return new Response('للأدمن بس', { status: 403 });

  const supabase = await createClient();
  const filters = parseStudentFilters(Object.fromEntries(new URL(request.url).searchParams));
  const fetchChunk = async (index: number) => {
    const { data, error } = await supabase.rpc('admin_students', rpcArgs(filters, CHUNK, index * CHUNK, index === 0));
    if (error) throw new Error(error.message);
    return (data ?? []) as StudentRow[];
  };

  // The first chunk runs before the response starts, so a failure is still a proper error page.
  let first: StudentRow[];
  try {
    first = await fetchChunk(0);
  } catch (error) {
    console.error('students export failed', error);
    return new Response('التصدير مش راضي يشتغل، جرّب تاني.', { status: 500 });
  }
  const total = Number(first[0]?.total ?? 0);
  const chunks = Math.ceil(total / CHUNK);
  const catalog = await getCatalog();
  const today = cairoDayKey();

  const out = new PassThrough();
  const workbook = new ExcelJS.stream.xlsx.WorkbookWriter({ stream: out, useStyles: true, useSharedStrings: false });
  workbook.creator = 'Mo Salah Team';
  workbook.created = new Date();

  (async () => {
    const sheet = workbook.addWorksheet('الطلاب', { views: [{ rightToLeft: true, state: 'frozen', ySplit: 1 }] });
    sheet.columns = COLUMNS;
    styleHeader(sheet.getRow(1));
    sheet.getRow(1).commit();
    sheet.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: COLUMNS.length } };

    // Offset pages can repeat a row when someone signs up mid-export.
    const seen = new Set<string>();
    let written = 0;
    const pending = new Map<number, Promise<StudentRow[]>>([[0, Promise.resolve(first)]]);
    for (let i = 0; i < chunks; i++) {
      for (let j = i + 1; j <= i + AHEAD && j < chunks; j++) {
        if (pending.has(j)) continue;
        const next = fetchChunk(j);
        next.catch(() => {});
        pending.set(j, next);
      }
      const rows = await pending.get(i)!;
      pending.delete(i);
      for (const s of rows) {
        if (seen.has(s.id)) continue;
        seen.add(s.id);
        const contact = splitContact(s.email, s.phone);
        sheet
          .addRow({
            name: s.full_name,
            phone: contact.phone,
            email: contact.email,
            grade: gradeName(catalog, s.grade_id),
            track: trackName(catalog, s.track_id),
            role: ROLE_LABELS[s.role],
            points: s.points,
            attempts: s.attempts,
            games: s.games,
            lastPlayed: s.last_played ? cairoWallClock(s.last_played) : null,
            joined: cairoWallClock(s.created_at),
          })
          .commit();
        written++;
      }
      if (rows.length < CHUNK) break;
    }
    sheet.commit();

    const info = workbook.addWorksheet('معلومات', { views: [{ rightToLeft: true }] });
    info.columns = [
      { key: 'k', width: 18 },
      { key: 'v', width: 40 },
    ];
    const lines: [string, string | number][] = [
      ['اتصدّر يوم', today],
      ['عدد الحسابات', written],
      ...describeFilters(filters, catalog),
      ['المواعيد', 'بتوقيت مصر'],
    ];
    for (const [k, v] of lines) {
      const row = info.addRow({ k, v });
      row.getCell(1).font = { bold: true, color: { argb: WINE } };
      row.commit();
    }
    info.commit();
    await workbook.commit();
  })().catch((error) => {
    console.error('students export failed mid-stream', error);
    out.destroy(error instanceof Error ? error : new Error(String(error)));
  });

  const name = `students-${today}.xlsx`;
  return new Response(Readable.toWeb(out) as ReadableStream<Uint8Array>, {
    headers: {
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': `attachment; filename="${name}"`,
      'Cache-Control': 'no-store',
    },
  });
}
