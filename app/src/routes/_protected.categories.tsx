import { createFileRoute } from "@tanstack/react-router";
import { SimpleCrudPage } from "@/components/app/simple-crud";

export const Route = createFileRoute("/_protected/categories")({
  head: () => ({
    meta: [
      { title: "Categories — AutoParts POS" },
      { name: "description", content: "Organise your spare-parts catalogue into categories." },
      { property: "og:title", content: "Categories — AutoParts POS" },
      { property: "og:description", content: "Organise your spare-parts catalogue into categories." },
    ],
  }),
  component: () => (
    <SimpleCrudPage
      table="categories"
      module="categories"
      title="Categories"
      subtitle="Group parts by type — engine, brakes, suspension, electrical and more"
    />
  ),
});
