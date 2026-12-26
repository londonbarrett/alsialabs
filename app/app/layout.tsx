import { AppSidebar } from "@/components/common/app-sidebar"
import { AiSearchInput } from "@/components/ai-search-input"
import { FocusRefresh } from "@/components/common/focus-refresh"
import { PermissionsProvider } from "@/components/common/permissions-provider"
import {
  SidebarInset,
  SidebarProvider,
  SidebarTrigger,
} from "@/components/ui/sidebar"
import { getScopedStoreId } from "@/actions/legacy/not-safe/stores"
import { getUserPermissions, requireAuth } from "@/lib/auth"

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const session = await requireAuth()
  const permissions = session.user?.id
    ? await getUserPermissions(session.user.id)
    : []
  const selectedStoreId = await getScopedStoreId()

  return (
    <SidebarProvider>
      <FocusRefresh />
      <PermissionsProvider permissions={permissions}>
        <AppSidebar
          role={session.user?.role}
          selectedStoreId={selectedStoreId}
          user={{
            name: session.user?.name ?? null,
            email: session.user?.email ?? null,
            image: session.user?.image ?? null,
          }}
        />
        {/* A definite shell height gives the calendar's flex chain a bounded
            space to fill; otherwise the 24-hour grid expands the document
            and the whole page scrolls. Other pages have no overflow clip,
            so their taller content still scrolls the document as before. */}
        <SidebarInset className="h-svh min-h-0">
          <header className="sticky top-0 z-1 flex shrink-0 items-center gap-2 border-b bg-background px-4 py-3">
            <SidebarTrigger />
            <AiSearchInput />
          </header>
          <section className="flex min-h-0 flex-1 flex-col">
            {children}
          </section>
        </SidebarInset>
      </PermissionsProvider>
    </SidebarProvider>
  )
}
