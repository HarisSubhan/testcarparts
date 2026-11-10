import {
  LayoutDashboard,
  ScanBarcode,
  Package,
  Tags,
  Layers,
  Users,
  Car,
  ReceiptText,
  ShoppingCart,
  Truck,
  Wallet,
  Landmark,
  BookOpen,
  BarChart3,
  Settings,
  ShieldCheck,
  History,
  Copy,
  HandCoins,
  type LucideIcon,
} from "lucide-react";

export interface NavItem {
  to: string;
  label: string;
  icon: LucideIcon;
  module: string;
  group: string;
}

export const NAV_ITEMS: NavItem[] = [
  { to: "/dashboard", label: "Dashboard", icon: LayoutDashboard, module: "dashboard", group: "Overview" },
  { to: "/pos", label: "POS Billing", icon: ScanBarcode, module: "invoices", group: "Overview" },

  { to: "/products", label: "Stock", icon: Package, module: "products", group: "Inventory" },
  { to: "/brands", label: "Brands", icon: Tags, module: "brands", group: "Inventory" },
  { to: "/categories", label: "Categories", icon: Layers, module: "categories", group: "Inventory" },

  { to: "/customers", label: "Customers", icon: Users, module: "customers", group: "Sales" },
  { to: "/vehicles", label: "Vehicles", icon: Car, module: "vehicles", group: "Sales" },
  { to: "/invoices", label: "Invoices", icon: ReceiptText, module: "invoices", group: "Sales" },
  { to: "/split-invoices", label: "Multi Invoice", icon: Copy, module: "invoices", group: "Sales" },

  { to: "/purchases", label: "Purchases", icon: ShoppingCart, module: "purchases", group: "Procurement" },
  { to: "/suppliers", label: "Suppliers", icon: Truck, module: "suppliers", group: "Procurement" },

  { to: "/dues", label: "Dues & Payments", icon: HandCoins, module: "invoices", group: "Finance" },
  { to: "/expenses", label: "Expenses", icon: Wallet, module: "expenses", group: "Finance" },
  { to: "/bank", label: "Bank", icon: Landmark, module: "bank", group: "Finance" },
  { to: "/ledger", label: "Ledger", icon: BookOpen, module: "ledger", group: "Finance" },
  { to: "/reports", label: "Reports", icon: BarChart3, module: "reports", group: "Finance" },

  { to: "/users", label: "Users & Roles", icon: ShieldCheck, module: "users", group: "System" },
  { to: "/audit", label: "Audit Log", icon: History, module: "audit", group: "System" },
  { to: "/settings", label: "Settings", icon: Settings, module: "settings", group: "System" },
];

export const NAV_GROUPS = ["Overview", "Inventory", "Sales", "Procurement", "Finance", "System"];

export const MODULES: { key: string; label: string; actions: string[] }[] = [
  { key: "dashboard", label: "Dashboard", actions: ["view"] },
  { key: "products", label: "Stock / Products", actions: ["view", "create", "edit", "delete", "import", "export"] },
  { key: "brands", label: "Brands", actions: ["view", "create", "edit", "delete", "import", "export"] },
  { key: "categories", label: "Categories", actions: ["view", "create", "edit", "delete", "import", "export"] },
  { key: "customers", label: "Customers", actions: ["view", "create", "edit", "delete", "import", "export"] },
  { key: "vehicles", label: "Vehicles", actions: ["view", "create", "edit", "delete", "export"] },
  {
    key: "invoices",
    label: "Invoices / POS",
    actions: ["view", "create", "edit", "delete", "cancel", "print", "export", "payment"],
  },
  { key: "purchases", label: "Purchases", actions: ["view", "create", "edit", "delete", "export", "payment"] },
  { key: "suppliers", label: "Suppliers", actions: ["view", "create", "edit", "delete", "import", "export"] },
  { key: "expenses", label: "Expenses", actions: ["view", "create", "edit", "delete", "export"] },
  { key: "bank", label: "Bank", actions: ["view", "create", "edit", "delete", "export"] },
  { key: "ledger", label: "Ledger", actions: ["view", "export"] },
  { key: "reports", label: "Reports", actions: ["view", "export", "print"] },
  { key: "settings", label: "Settings", actions: ["view", "edit"] },
  { key: "audit", label: "Audit Log", actions: ["view", "export"] },
  { key: "users", label: "Users", actions: ["view", "create", "edit", "delete", "permissions"] },
];
