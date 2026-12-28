"use client"

import { buttonVariants } from "@/components/ui/button"
import { cn } from "cn"
import { ChevronLeft, ChevronRight, Loader2Icon } from "lucide-react"
import Link from "next/link"
import { memo } from "react"
import type { CalendarNavLinks, CalendarView } from "../types"

const views: CalendarView[] = ["month", "week", "day"]

type CalendarToolbarProps = {
  title: string
  view: CalendarView
  labels: Record<"today" | "month" | "week" | "day", string>
  navLinks: CalendarNavLinks
  isPending?: boolean
}

export const CalendarToolbar = memo(function CalendarToolbar({
  title,
  view,
  labels,
  navLinks,
  isPending,
}: CalendarToolbarProps) {
  const linkProps = { scroll: false } as const

  return (
    <div className="flex flex-wrap items-center gap-3">
      <div className="flex items-center gap-1">
        <Link
          href={navLinks.today}
          {...linkProps}
          className={buttonVariants({ variant: "outline", size: "sm" })}
        >
          {labels.today}
        </Link>
        <Link
          href={navLinks.prev}
          {...linkProps}
          aria-label="Previous"
          className={buttonVariants({ variant: "ghost", size: "icon-sm" })}
        >
          <ChevronLeft />
        </Link>
        <Link
          href={navLinks.next}
          {...linkProps}
          aria-label="Next"
          className={buttonVariants({ variant: "ghost", size: "icon-sm" })}
        >
          <ChevronRight />
        </Link>
      </div>

      <div className="flex min-w-0 flex-1 items-center gap-2">
        <h2 className="truncate text-lg font-semibold tracking-tight">
          {title}
        </h2>
        {isPending && (
          <Loader2Icon
            aria-hidden="true"
            className="size-4 shrink-0 animate-spin text-muted-foreground"
          />
        )}
      </div>

      <div
        role="group"
        aria-label="View"
        className="flex items-center rounded-md border bg-muted/50 p-0.5"
      >
        {views.map((v) => (
          <Link
            key={v}
            href={navLinks.views[v]}
            {...linkProps}
            aria-current={view === v ? "page" : undefined}
            className={cn(
              "rounded-[min(var(--radius-md),6px)] px-2.5 py-1 text-sm font-medium capitalize transition-colors",
              view === v
                ? "bg-background text-foreground shadow-xs"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            {labels[v]}
          </Link>
        ))}
      </div>
    </div>
  )
})
