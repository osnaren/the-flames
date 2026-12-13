import { countComparison } from './countComparison';
import { GuideDownloads } from './GuideDownloads';

export function PaperGame() {
  return (
    <section
      id="paper-game"
      aria-labelledby="paper-title"
      className="text-on-surface-variant scroll-mt-24 space-y-4 text-sm leading-7"
    >
      <h2 id="paper-title" className="font-heading text-on-surface text-2xl font-bold">
        One pair of names, two FLAMES games
      </h2>
      <p>
        Try Ria and Sam. Cross out the A in each name. R, I, S and M give you a count of four. Ask a friend to play
        before you tell them which rule to use.
      </p>
      <ol className="space-y-2">
        <li>
          <strong>Stop on the first letter you land on.</strong> Count F, L, A, M. Your answer is M for Marriage.
        </li>
        <li>
          <strong>Keep the last letter standing.</strong> Cross out M instead. Count E, S, F, L and remove L. Keep
          counting by fours to remove F, A and S. Only E remains. This calculator calls that Enemies.
        </li>
      </ol>
      <GuideDownloads />
      <p>
        <strong>Will the two rules ever agree?</strong> For any positive count, the first game picks the very letter the
        second game removes first. The answers must be different. You can check a full cycle below.
      </p>
      <details>
        <summary className="text-on-surface cursor-pointer font-semibold">
          Compare both rules for counts 1 to 60
        </summary>
        <p className="my-3">
          Adding 60 steps takes you around each possible circle a whole number of times because 6, 5, 4, 3 and 2 all
          divide 60. For example, 64 plays like 4. The table uses the calculator’s elimination rounds. These are
          possible counts, not statistics about players.
        </p>
        <div
          className="border-outline-variant/40 max-h-80 overflow-auto rounded-xl border"
          // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- Keyboard users need to scroll the table independently.
          tabIndex={0}
          role="region"
          aria-label="Scrollable count comparison"
        >
          <table className="w-full text-center text-xs tabular-nums sm:text-sm">
            <caption className="sr-only">FLAMES results by uncancelled letter count</caption>
            <thead className="bg-surface text-on-surface sticky top-0">
              <tr>
                {['Count', 'Stop', 'Cross out in order', 'Last'].map((label) => (
                  <th scope="col" key={label} className="p-2">
                    {label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {countComparison.map(({ count, single, removed, result }) => (
                <tr key={count} className="border-outline-variant/30 border-t">
                  <th scope="row" className="py-2">
                    {count}
                  </th>
                  <td>{single}</td>
                  <td>{removed.join(' → ')}</td>
                  <td>{result}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </section>
  );
}
