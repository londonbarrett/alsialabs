"use client"

import { Button } from "@/components/ui/button"
import type { ExpenseCardActions, ExpenseRow } from "@/lib/types"
import { Plus } from "lucide-react"
import { useTranslations } from "next-intl"
import { ExpenseList } from "./expense-list"

type ExpensesCardMobileProps = {
  projectId: string
  rows: ExpenseRow[]
  canEdit: boolean
  canDelete: boolean
  canAdd: boolean
  onAdd: () => void
  actions: ExpenseCardActions
}

/** The phone presentation of the expenses index; the table owns desktop. */
export function ExpensesCardMobile({
  projectId,
  rows,
  canEdit,
  canDelete,
  canAdd,
  onAdd,
  actions,
}: ExpensesCardMobileProps) {
  const t = useTranslations()

  return (
    <>
      <div
        className={
          rows.length === 0
            ? "hidden"
            : "relative flex flex-1 flex-col pb-24 md:hidden"
        }
      >
        <ExpenseList
          projectId={projectId}
          rows={rows}
          canEdit={canEdit}
          canDelete={canDelete}
          actions={actions}
        />
        {canAdd && rows.length > 0 && (
          <button
            type="button"
            data-slot="add-expense-label"
            onClick={onAdd}
            className="absolute right-20 bottom-8 text-base font-medium text-primary"
          >
            {t("projects.expenses.addExpense")}
          </button>
        )}
      </div>

      {/* The empty state owns the add control; no floating CTA then. */}
      {canAdd && rows.length > 0 && (
        <Button
          aria-label={t("projects.expenses.addExpense")}
          onClick={onAdd}
          size="icon"
          className="fixed right-6 bottom-4 z-40 size-14 rounded-full shadow-lg md:hidden"
        >
          <Plus data-icon />
        </Button>
      )}
    </>
  )
}
