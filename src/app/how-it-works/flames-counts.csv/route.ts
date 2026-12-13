import { countComparison } from '../countComparison';

export const dynamic = 'force-static';

export function GET() {
  const rows = countComparison.map(({ count, single, removed, result }) =>
    [count, single, ...removed, result].join(',')
  );
  return new Response(
    ['count,single_pass,removed_1,removed_2,removed_3,removed_4,removed_5,last_standing', ...rows, ''].join('\r\n'),
    {
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': 'attachment; filename="flames-counts.csv"',
      },
    }
  );
}
