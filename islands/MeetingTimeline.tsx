import { useSignal } from "@preact/signals"
import { Explorable } from "@spy4x/preact-ui/explorable"
import { RadioChips } from "@spy4x/preact-ui/radio-chips"
import { trackPostTry } from "../lib/analytics.ts"
import { meetings } from "../lib/meeting-timeline.ts"

/** Compare the same local start against two bookings across Berlin's clock changes. */
export default function MeetingTimeline({ post }: { post: string }) {
  const selected = useSignal(0)
  const meeting = meetings[selected.value]
  return (
    <Explorable
      id="meeting-timeline-figure"
      title="Is 03:00 free in Berlin?"
      controls={
        <RadioChips
          legend="Clock change in 2027"
          name="meeting-date"
          optionsClass="[&>label]:min-h-11 [&>label]:min-w-27"
          options={meetings.map(({ date }, i) => ({
            label: date,
            value: String(i),
          }))}
          value={String(selected.value)}
          onChange={(value) => {
            selected.value = Number(value)
            trackPostTry(post, "MeetingTimeline")
          }}
        />
      }
    >
      <p role="status" class="mb-4 text-base">{meeting.answer}</p>
      <table class="w-full table-fixed text-start text-sm tabular-nums">
        <thead>
          <tr>
            <th scope="col" class="w-1/4 pb-2 text-start font-semibold">
              Elapsed
            </th>
            <th scope="col" class="pb-2 text-start font-semibold">
              Berlin time
            </th>
            <th scope="col" class="w-1/5 pb-2 text-end font-semibold">UTC</th>
          </tr>
        </thead>
        <tbody>
          {meeting.rows.map(([elapsed, local, offset, utc]) => (
            <tr key={elapsed} class="border-t border-rule align-top">
              <th scope="row" class="py-2 text-start font-normal">{elapsed}</th>
              <td class="py-2">
                {local} <span class="block text-muted sm:inline">{offset}</span>
              </td>
              <td class="py-2 text-end">{utc}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </Explorable>
  )
}
