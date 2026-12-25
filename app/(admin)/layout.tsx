import RoleGuard from "@/components/RoleGuard";
import MfaGate from "@/components/admin/MfaGate";
import Shell from "@/components/Shell";

export default function AdminLayout({ children }: LayoutProps<"/">) {
  return (
    <RoleGuard allow={["admin"]}>
      <MfaGate>
        <Shell>{children}</Shell>
      </MfaGate>
    </RoleGuard>
  );
}
