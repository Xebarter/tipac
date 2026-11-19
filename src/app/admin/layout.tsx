import type { ReactNode } from "react";
import Header from "./components/Header";
import Sidebar from "./components/Sidebar";
import { cookies } from "next/headers";

export default async function AdminLayout({
  children,
}: {
  children: ReactNode;
}) {
  const cookieStore = await cookies();
  const sessionCookie = cookieStore.get("admin_session");
  const isAuthenticated = !!sessionCookie;

  if (!isAuthenticated) {
    // Unauthenticated: render children without any shell (login page handles its own UI)
    return <>{children}</>;
  }

  return (
    <div className="flex min-h-screen bg-[hsl(220,20%,97%)]">
      {/* Persistent sidebar on lg+ */}
      <Sidebar />

      {/* Main column */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Mobile header + bottom bar — hidden on lg+ via CSS inside the component */}
        <Header />

        {/* Page content — extra bottom padding clears the mobile action bar */}
        <main className="flex-1 p-3 pb-[calc(5.5rem+env(safe-area-inset-bottom))] sm:p-6 lg:p-8 lg:pb-8">
          {children}
        </main>
      </div>
    </div>
  );
}