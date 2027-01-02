/** The two Berlin bookings in mig's overlap tests, in elapsed order. */
export const meetings = [
  {
    date: "28 March",
    answer: "No. The booking has 30 minutes left.",
    rows: [
      ["Start", "01:30", "UTC+01:00", "00:30"],
      ["30 min", "03:00", "UTC+02:00", "01:00"],
      ["60 min", "03:30", "UTC+02:00", "01:30"],
    ],
  },
  {
    date: "31 October",
    answer: "Yes. It ended 30 minutes ago.",
    rows: [
      ["Start", "First 02:00", "UTC+02:00", "00:00"],
      ["60 min", "Second 02:00", "UTC+01:00", "01:00"],
      ["90 min", "Second 02:30", "UTC+01:00", "01:30"],
    ],
  },
] as const

/** Keep both days visible when the reader can't switch dates. */
export function meetingMarkdown() {
  return meetings.map(({ date, answer, rows }) =>
    [
      `**${date} 2027. Is 03:00 free in Berlin?** ${answer}`,
      "",
      "| Elapsed | Berlin time | UTC |",
      "| --- | --- | --- |",
      ...rows.map(([elapsed, local, offset, utc]) =>
        `| ${elapsed} | ${local} ${offset} | ${utc} |`
      ),
    ].join("\n")
  ).join("\n\n")
}
