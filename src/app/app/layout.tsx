import AppNav from "@/components/AppNav";
import AppBottomNav from "@/components/AppBottomNav";
import AppHeader from "@/components/AppHeader";
import AppSessionGuard from "@/components/AppSessionGuard";
import HouseholdSwitcher from "@/components/HouseholdSwitcher";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="app-shell app-shell--sidebar">
      <AppHeader />
      <aside className="app-sidebar sans">
        <HouseholdSwitcher />
        <AppNav />
      </aside>
      <div className="app-content">
        <AppSessionGuard />
        {children}
      </div>
      <AppBottomNav />
    </div>
  );
}
