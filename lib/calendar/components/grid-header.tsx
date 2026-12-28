import { cn } from "cn"
import Link from "next/link"
import { memo } from "react"
import { capitalize, isToday } from "../util/date"

type GridHeaderProps = {
  days: Date[]
  locale: string
  dayHref: (date: Date) => string
}

export const GridHeader = memo(function GridHeader({
  days,
  locale,
  dayHref,
}: GridHeaderProps) {
  const weekdayFormatter = new Intl.DateTimeFormat(locale, {
    weekday: "long",
  })
  const gridTemplateColumns = `repeat(${days.length}, minmax(0, 1fr))`

  return (
    <div className="flex shrink-0 border-b bg-muted/30">
      <div className="w-14 shrink-0 border-r" />
      <div className="grid flex-1" style={{ gridTemplateColumns }}>
        {days.map((day) => (
          <Link
            key={day.toISOString()}
            href={dayHref(day)}
            scroll={false}
            className="flex items-center justify-center gap-1.5 border-r py-2 text-xs font-medium text-muted-foreground hover:bg-muted last:border-r-0 hover:text-foreground"
          >
            {capitalize(weekdayFormatter.format(day))}
            <span
              className={cn(
                "flex size-6 items-center justify-center rounded-full tabular-nums",
                isToday(day) &&
                  "border border-orange bg-orange/20 font-semibold text-orange"
              )}
            >
              {day.getDate()}
            </span>
          </Link>
        ))}
      </div>
    </div>
  )
})
