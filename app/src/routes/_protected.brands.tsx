import { createFileRoute } from "@tanstack/react-router";
import { SimpleCrudPage } from "@/components/app/simple-crud";

export const Route = createFileRoute("/_protected/brands")({
  head: () => ({
    meta: [
      { title: "Brands — AutoParts POS" },
      { name: "description", content: "Manage the spare-parts brands you stock and sell." },
      { property: "og:title", content: "Brands — AutoParts POS" },
      { property: "og:description", content: "Manage the spare-parts brands you stock and sell." },
    ],
  }),
  component: () => (
    <SimpleCrudPage
      table="brands"
      module="brands"
      title="Brands"
      subtitle="Manufacturers and part brands used across your catalogue"
    />
  ),
});
