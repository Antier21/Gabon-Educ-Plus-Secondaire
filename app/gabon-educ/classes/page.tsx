import { ClassesManagerLocal } from "@/components/ClassesManagerLocal";
import { RequireRole } from "@/components/RequireRole";
import { SECRETARIAT_ROLES } from "@/lib/roles/page-policies";
import { productTitle } from "@/lib/product-edition";

export const metadata = {
  title: productTitle("Gestion des classes"),
};

export default function ClassesAdministrationPage() {
  return <RequireRole allow={SECRETARIAT_ROLES} what="La gestion des classes"><ClassesManagerLocal /></RequireRole>;
}
