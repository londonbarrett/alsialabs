"use client"

import type { ExpenseCardActions, ExpenseRow } from "@/lib/types"
import { ExpenseListItem } from "./expense-list-item"

type ExpenseListProps = {
  projectId: string
  rows: ExpenseRow[]
  canEdit: boolean
  canDelete: boolean
  actions: ExpenseCardActions
}

/** The mobile expenses index: one item per row, sharing the desktop actions. */
export function ExpenseList({
  projectId,
  rows,
  canEdit,
  canDelete,
  actions,
}: ExpenseListProps) {
  return (
    <div className="divide-y rounded-md border">
      {rows.map((row) => (
        <ExpenseListItem
          key={row.key}
          projectId={projectId}
          row={row}
          canEdit={canEdit}
          canDelete={canDelete}
          actions={actions}
        />
      ))}
    </div>
  )
}
