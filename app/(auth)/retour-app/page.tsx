import { Suspense } from "react";
import AppReturn from "@/components/access/AppReturn";

export default function AppReturnPage() {
  return (
    <Suspense fallback={null}>
      <AppReturn />
    </Suspense>
  );
}
