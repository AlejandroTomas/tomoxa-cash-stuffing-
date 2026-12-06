import type { Metadata } from "next";
import { CategoriesPage } from "@/features/ledger/components/categories/CategoriesPage";

export const metadata: Metadata = { title: "Categorías y topes" };

export default function Page() {
  return <CategoriesPage />;
}
