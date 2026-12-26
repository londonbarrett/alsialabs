import { getCalendarTasks } from "@/actions/calendar"
import { CalendarView } from "@/components/calendar/calendar-view"
import { PageHeader } from "@/components/common/page-header"
import type { CalendarLabels } from "@/lib/calendar"
import { CalendarDays } from "lucide-react"
import { getTranslations } from "next-intl/server"
import { Suspense } from "react"

type CalendarContentProps = {
  labels: Partial<CalendarLabels>
}

/**
 * Task schedules load once with the page. The view and period themselves
 * come from the URL on the client, so navigating between periods does not
 * re-render this server component or refetch the schedules.
 */
async function CalendarContent({ labels }: CalendarContentProps) {
  const result = await getCalendarTasks()
  return <CalendarView tasks={result.data ?? []} labels={labels} />
}

export default async function CalendarPage() {
  const t = await getTranslations()

  // Fill whatever height the dashboard layout leaves below its header
  // instead of guessing it with a viewport calc: a fixed
  // `100svh - 3rem` overflowed by the header's real height and made the
  // page scroll. `min-h-0` lets the calendar shrink into the space
  // rather than push the page taller.
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-6 overflow-hidden p-6">
      <PageHeader
        title={t("nav.calendario")}
        subtitle={t("calendar.subtitle")}
        icon={CalendarDays}
      />
      <Suspense
        fallback={
          <div className="min-h-0 flex-1 animate-pulse rounded-xl bg-muted" />
        }
      >
        <CalendarContent
          labels={{
            today: t("calendar.today"),
            month: t("calendar.month"),
            week: t("calendar.week"),
            day: t("calendar.day"),
            moreEvents: t("calendar.moreEvents"),
            allDay: t("calendar.allDay"),
          }}
        />
      </Suspense>
    </div>
  )
}
