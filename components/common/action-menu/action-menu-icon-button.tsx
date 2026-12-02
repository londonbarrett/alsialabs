"use client"

import { Button, buttonVariants } from "@/components/ui/button"
import { cn } from "cn"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"
import type { MenuAction } from "@/lib/types"
import Link from "next/link"

interface ActionMenuIconButtonProps {
  action: MenuAction
}

/** One action in the desktop action row, always with a tooltip label. */
export function ActionMenuIconButton({ action }: ActionMenuIconButtonProps) {
  const Icon = action.icon
  const destructive = action.destructive && "text-destructive hover:text-destructive"

  // A link action must be passed to TooltipTrigger directly: nesting a
  // render prop inside another render prop loses the inner one.
  const trigger = action.href ? (
    <Link
      href={action.href}
      aria-label={action.label}
      className={cn(
        buttonVariants({ variant: "ghost", size: "icon-sm" }),
        destructive
      )}
    >
      <Icon aria-hidden="true" />
    </Link>
  ) : (
    <Button
      variant="ghost"
      size="icon-sm"
      className={cn(destructive)}
      aria-label={action.label}
      onClick={action.onClick}
    >
      <Icon aria-hidden="true" />
    </Button>
  )

  return (
    <Tooltip>
      <TooltipTrigger render={trigger} />
      <TooltipContent>{action.label}</TooltipContent>
    </Tooltip>
  )
}
