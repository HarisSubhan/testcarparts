import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api-client";
import { useAuth } from "@/hooks/use-auth";
import { PageHeader, SectionCard, NoAccess, EmptyState } from "@/components/app/ui-kit";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "sonner";
import { ACCENTS, ACCENT_SWATCH, useTheme } from "@/lib/theme";
import { cn } from "@/lib/utils";
import { money } from "@/lib/format";
import { AlertTriangle, KeyRound, Save, Settings as SettingsIcon, Upload } from "lucide-react";

export const Route = createFileRoute("/_protected/settings")({
  head: () => ({
    meta: [
      { title: "Settings — AutoParts POS" },
      { name: "description", content: "Company profile, branding, invoice templates, appearance and account settings." },
      { property: "og:title", content: "Settings — AutoParts POS" },
      { property: "og:description", content: "Company profile, branding, invoice templates and appearance." },
    ],
  }),
  component: SettingsPage,
});

type SystemSettings = {
  company_name: string;
  company_phone: string | null;
  company_email: string | null;
  company_address: string | null;
  company_website: string | null;
  tax_number: string | null;
  currency_symbol: string;
  currency_code: string;
  default_tax_rate: number;
  tax_enabled: boolean;
  invoice_prefix: string;
  low_stock_default: number;
  default_theme: string;
  accent_color: string;
  logo_data: string | null;
  favicon_data: string | null;
  whatsapp_enabled: boolean;
};

type InvoiceSettings = {
  paper_size: "A4" | "A5";
  design: string;
  primary_color: string;
  enabled: boolean;
  show_logo: boolean;
  show_address: boolean;
  show_phone: boolean;
  show_email: boolean;
  show_website: boolean;
  show_tax: boolean;
  show_vehicle: boolean;
  show_payment_info: boolean;
  show_bank_details: boolean;
  show_signature: boolean;
  show_discount_column: boolean;
  show_terms: boolean;
  company_name_override: string | null;
  bank_details: string | null;
  payment_info: string | null;
  header_note: string | null;
  footer_note: string | null;
  terms: string | null;
};

const DESIGNS = [
  { key: "design1", label: "Design 1 — Modern" },
  { key: "design2", label: "Design 2 — Classic" },
  { key: "design3", label: "Design 3 — Minimal" },
];

function fileToDataUrl(file: File) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

function SettingsPage() {
  const { can, profile, refresh } = useAuth();
  const qc = useQueryClient();
  const { accent, setAccent, mode, setMode } = useTheme();
  const [sys, setSys] = useState<SystemSettings | null>(null);
  const [invMap, setInvMap] = useState<Record<string, InvoiceSettings>>({});
  const [fullName, setFullName] = useState(profile?.full_name ?? "");
  const [username, setUsername] = useState(profile?.username ?? "");
  const [phone, setPhone] = useState(profile?.phone ?? "");
  const [newPassword, setNewPassword] = useState("");

  const query = useQuery({
    queryKey: ["settings-page"],
    queryFn: async () => {
      const [s, i] = await Promise.all([
        api.from("system_settings").select("*").eq("id", true).maybeSingle(),
        api.from("invoice_settings").select("*").order("paper_size"),
      ]);
      if (s.error) throw new Error(`System settings: ${s.error.message}`);
      if (i.error) throw new Error(`Invoice settings: ${i.error.message}`);
      return {
        sys: s.data as unknown as SystemSettings | null,
        inv: (i.data ?? []) as unknown as InvoiceSettings[],
      };
    },
    retry: 1,
  });

  useEffect(() => {
    if (query.data?.sys) setSys(query.data.sys);
    if (query.data?.inv?.length) {
      const map: Record<string, InvoiceSettings> = {};
      query.data.inv.forEach((row) => (map[row.paper_size] = row));
      setInvMap(map);
    }
  }, [query.data]);

  useEffect(() => {
    setFullName(profile?.full_name ?? "");
    setUsername(profile?.username ?? "");
    setPhone(profile?.phone ?? "");
  }, [profile]);

  const saveSys = useMutation({
    mutationFn: async () => {
      if (!sys) return;
      const { error } = await api.from("system_settings").update(sys as never).eq("id", true);
      if (error) throw error;
      await api.rpc("log_audit", { _action: "update", _module: "settings", _reference: "system" });
    },
    onSuccess: () => {
      toast.success("Settings saved");
      void qc.invalidateQueries({ queryKey: ["system_settings"] });
      void qc.invalidateQueries({ queryKey: ["settings-page"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const saveInv = useMutation({
    mutationFn: async (paper: "A4" | "A5") => {
      const row = invMap[paper];
      if (!row) return;
      const { paper_size: _p, ...patch } = row;
      const { error } = await api.from("invoice_settings").update(patch as never).eq("paper_size", paper);
      if (error) throw error;
      await api.rpc("log_audit", { _action: "update", _module: "settings", _reference: `invoice_${paper}` });
    },
    onSuccess: (_d, paper) => {
      toast.success(`${paper} invoice settings saved`);
      void qc.invalidateQueries({ queryKey: ["invoice_settings"] });
      void qc.invalidateQueries({ queryKey: ["settings-page"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const saveProfile = useMutation({
    mutationFn: async () => {
      const { error } = await api
        .from("profiles")
        .update({ full_name: fullName || null, phone: phone || null, username: username.trim() })
        .eq("id", profile?.id ?? "");
      if (error) throw error;
    },
    onSuccess: async () => {
      toast.success("Profile updated");
      await refresh();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const changeOwnPassword = useMutation({
    mutationFn: async () => {
      if (newPassword.length < 6) throw new Error("Password must be at least 6 characters");
      const { error } = await api.auth.updateUser({ password: newPassword });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Password changed");
      setNewPassword("");
    },
    onError: (e: Error) => toast.error(e.message),
  });

  if (!can("settings", "view")) return <NoAccess module="Settings" />;
  const editable = can("settings", "edit");

  if (query.isLoading) {
    return (
      <div className="space-y-6">
        <PageHeader title="Settings" subtitle="Company profile, branding, invoices and appearance" icon={SettingsIcon} />
        <div className="grid gap-4">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-40 w-full rounded-2xl" />
          ))}
        </div>
      </div>
    );
  }

  if (query.isError) {
    return (
      <div className="space-y-6">
        <PageHeader title="Settings" icon={SettingsIcon} />
        <SectionCard title="Could not load settings">
          <div className="flex items-start gap-3">
            <AlertTriangle className="mt-0.5 size-5 text-destructive" />
            <div className="space-y-3">
              <p className="text-sm text-muted-foreground">{(query.error as Error).message}</p>
              <Button variant="outline" onClick={() => void query.refetch()}>
                Try again
              </Button>
            </div>
          </div>
        </SectionCard>
      </div>
    );
  }

  if (!sys) {
    return (
      <div className="space-y-6">
        <PageHeader title="Settings" icon={SettingsIcon} />
        <EmptyState title="No settings record" description="The system settings row is missing. Contact support." />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader title="Settings" subtitle="Company profile, branding, invoices and appearance" icon={SettingsIcon} />

      <Tabs defaultValue="general">
        <TabsList className="flex-wrap">
          <TabsTrigger value="general">General</TabsTrigger>
          <TabsTrigger value="branding">Branding</TabsTrigger>
          <TabsTrigger value="appearance">Appearance</TabsTrigger>
          <TabsTrigger value="invoice">Invoice settings</TabsTrigger>
          <TabsTrigger value="account">Account</TabsTrigger>
        </TabsList>

        <TabsContent value="general" className="mt-5 space-y-5">
          <SectionCard title="Business profile" description="Shown on invoices and reports">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label>Company name</Label>
                <Input value={sys.company_name} onChange={(e) => setSys({ ...sys, company_name: e.target.value })} />
              </div>
              <div className="space-y-2">
                <Label>Phone</Label>
                <Input value={sys.company_phone ?? ""} onChange={(e) => setSys({ ...sys, company_phone: e.target.value })} />
              </div>
              <div className="space-y-2">
                <Label>Email</Label>
                <Input value={sys.company_email ?? ""} onChange={(e) => setSys({ ...sys, company_email: e.target.value })} />
              </div>
              <div className="space-y-2">
                <Label>Website</Label>
                <Input value={sys.company_website ?? ""} onChange={(e) => setSys({ ...sys, company_website: e.target.value })} />
              </div>
              <div className="space-y-2 sm:col-span-2">
                <Label>Address</Label>
                <Textarea value={sys.company_address ?? ""} onChange={(e) => setSys({ ...sys, company_address: e.target.value })} />
              </div>
              <div className="space-y-2">
                <Label>Tax / NTN number</Label>
                <Input value={sys.tax_number ?? ""} onChange={(e) => setSys({ ...sys, tax_number: e.target.value })} />
              </div>
              <div className="space-y-2">
                <Label>Invoice prefix</Label>
                <Input value={sys.invoice_prefix} onChange={(e) => setSys({ ...sys, invoice_prefix: e.target.value })} />
              </div>
            </div>
          </SectionCard>

          <SectionCard title="Money & stock defaults">
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div className="space-y-2">
                <Label>Currency symbol</Label>
                <Input value={sys.currency_symbol} onChange={(e) => setSys({ ...sys, currency_symbol: e.target.value })} />
              </div>
              <div className="space-y-2">
                <Label>Currency code</Label>
                <Input value={sys.currency_code} onChange={(e) => setSys({ ...sys, currency_code: e.target.value })} />
              </div>
              <div className="space-y-2">
                <Label>Default tax rate (%)</Label>
                <Input
                  type="number"
                  value={sys.default_tax_rate}
                  onChange={(e) => setSys({ ...sys, default_tax_rate: Number(e.target.value) })}
                />
              </div>
              <div className="space-y-2">
                <Label>Low stock alert level</Label>
                <Input
                  type="number"
                  value={sys.low_stock_default}
                  onChange={(e) => setSys({ ...sys, low_stock_default: Number(e.target.value) })}
                />
              </div>
            </div>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <label className="flex items-center justify-between rounded-xl border border-border px-4 py-3">
                <span className="text-sm font-medium">Enable tax on invoices</span>
                <Switch checked={sys.tax_enabled} onCheckedChange={(v) => setSys({ ...sys, tax_enabled: v })} />
              </label>
              <label className="flex items-center justify-between rounded-xl border border-border px-4 py-3">
                <span className="text-sm font-medium">WhatsApp share buttons</span>
                <Switch checked={sys.whatsapp_enabled} onCheckedChange={(v) => setSys({ ...sys, whatsapp_enabled: v })} />
              </label>
            </div>
          </SectionCard>

          {editable ? (
            <Button onClick={() => saveSys.mutate()} disabled={saveSys.isPending}>
              <Save className="mr-2 size-4" /> Save general settings
            </Button>
          ) : null}
        </TabsContent>

        <TabsContent value="branding" className="mt-5 space-y-5">
          <SectionCard title="Logo & favicon" description="Stored in the database and used across the app and invoices">
            <div className="flex flex-wrap items-start gap-8">
              <div className="space-y-2">
                <Label>Logo</Label>
                <div className="flex items-center gap-3">
                  {sys.logo_data ? (
                    <img src={sys.logo_data} alt="Logo preview" className="size-16 rounded-xl border object-contain p-1" />
                  ) : (
                    <div className="flex size-16 items-center justify-center rounded-xl bg-muted text-muted-foreground">
                      <Upload className="size-5" />
                    </div>
                  )}
                  <div className="space-y-2">
                    <Input
                      type="file"
                      accept="image/*"
                      className="max-w-[240px]"
                      onChange={async (e) => {
                        const f = e.target.files?.[0];
                        if (f) setSys({ ...sys, logo_data: await fileToDataUrl(f) });
                      }}
                    />
                    {sys.logo_data ? (
                      <Button variant="ghost" size="sm" onClick={() => setSys({ ...sys, logo_data: null })}>
                        Remove logo
                      </Button>
                    ) : null}
                  </div>
                </div>
              </div>
              <div className="space-y-2">
                <Label>Favicon</Label>
                <div className="flex items-center gap-3">
                  {sys.favicon_data ? (
                    <img src={sys.favicon_data} alt="Favicon preview" className="size-12 rounded-lg border object-contain p-1" />
                  ) : (
                    <div className="flex size-12 items-center justify-center rounded-lg bg-muted text-muted-foreground">
                      <Upload className="size-4" />
                    </div>
                  )}
                  <div className="space-y-2">
                    <Input
                      type="file"
                      accept="image/*"
                      className="max-w-[240px]"
                      onChange={async (e) => {
                        const f = e.target.files?.[0];
                        if (f) setSys({ ...sys, favicon_data: await fileToDataUrl(f) });
                      }}
                    />
                    {sys.favicon_data ? (
                      <Button variant="ghost" size="sm" onClick={() => setSys({ ...sys, favicon_data: null })}>
                        Remove favicon
                      </Button>
                    ) : null}
                  </div>
                </div>
              </div>
            </div>
          </SectionCard>

          {editable ? (
            <Button onClick={() => saveSys.mutate()} disabled={saveSys.isPending}>
              <Save className="mr-2 size-4" /> Save branding
            </Button>
          ) : null}
        </TabsContent>

        <TabsContent value="appearance" className="mt-5 space-y-5">
          <SectionCard title="Theme" description="Applies to your browser instantly">
            <div className="flex flex-wrap gap-3">
              {(["light", "dark"] as const).map((m) => (
                <button
                  key={m}
                  onClick={() => setMode(m)}
                  className={cn(
                    "card-3d card-3d-hover w-40 rounded-2xl p-4 text-left capitalize",
                    mode === m && "ring-2 ring-primary",
                  )}
                >
                  <div
                    className="mb-3 h-16 rounded-xl border border-border"
                    style={{ background: m === "dark" ? "oklch(0.19 0.012 60)" : "oklch(0.985 0.004 90)" }}
                  />
                  <span className="text-sm font-medium">{m} mode</span>
                </button>
              ))}
            </div>
            <div className="mt-4 max-w-xs space-y-2">
              <Label>Company default theme</Label>
              <Select value={sys.default_theme} onValueChange={(v) => setSys({ ...sys, default_theme: v })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="light">Light</SelectItem>
                  <SelectItem value="dark">Dark</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </SectionCard>

          <SectionCard title="Accent colour">
            <div className="flex flex-wrap gap-3">
              {ACCENTS.map((a) => (
                <button
                  key={a}
                  onClick={() => {
                    setAccent(a);
                    setSys({ ...sys, accent_color: a });
                  }}
                  className={cn(
                    "size-11 rounded-2xl border-2 transition-transform hover:scale-110",
                    accent === a ? "border-foreground" : "border-transparent",
                  )}
                  style={{ background: ACCENT_SWATCH[a] }}
                  aria-label={a}
                />
              ))}
            </div>
            {editable ? (
              <Button className="mt-5" variant="outline" onClick={() => saveSys.mutate()} disabled={saveSys.isPending}>
                <Save className="mr-2 size-4" /> Save as company default
              </Button>
            ) : null}
          </SectionCard>
        </TabsContent>

        <TabsContent value="invoice" className="mt-5">
          <Tabs defaultValue="A4">
            <TabsList>
              <TabsTrigger value="A4">A4 invoice</TabsTrigger>
              <TabsTrigger value="A5">A5 invoice</TabsTrigger>
            </TabsList>
            {(["A4", "A5"] as const).map((paper) => {
              const row = invMap[paper];
              return (
                <TabsContent key={paper} value={paper} className="mt-5 space-y-5">
                  {!row ? (
                    <EmptyState title={`No ${paper} template`} description="The template row is missing." />
                  ) : (
                    <>
                      <div className="grid gap-5 lg:grid-cols-[1.2fr_1fr]">
                        <div className="space-y-5">
                          <SectionCard title={`${paper} layout`} description="Configured independently from the other paper size">
                            <div className="grid gap-4 sm:grid-cols-2">
                              <div className="space-y-2">
                                <Label>Design</Label>
                                <Select
                                  value={row.design}
                                  onValueChange={(v) => setInvMap({ ...invMap, [paper]: { ...row, design: v } })}
                                >
                                  <SelectTrigger><SelectValue /></SelectTrigger>
                                  <SelectContent>
                                    {DESIGNS.map((d) => (
                                      <SelectItem key={d.key} value={d.key}>{d.label}</SelectItem>
                                    ))}
                                  </SelectContent>
                                </Select>
                              </div>
                              <div className="space-y-2">
                                <Label>Invoice colour</Label>
                                <Input
                                  type="color"
                                  className="h-9 p-1"
                                  value={row.primary_color}
                                  onChange={(e) => setInvMap({ ...invMap, [paper]: { ...row, primary_color: e.target.value } })}
                                />
                              </div>
                              <div className="space-y-2 sm:col-span-2">
                                <Label>Company name override (optional)</Label>
                                <Input
                                  value={row.company_name_override ?? ""}
                                  onChange={(e) =>
                                    setInvMap({ ...invMap, [paper]: { ...row, company_name_override: e.target.value } })
                                  }
                                />
                              </div>
                            </div>

                            <label className="mt-4 flex items-center justify-between rounded-xl border border-border px-4 py-3">
                              <span className="text-sm font-medium">Enable {paper} printing</span>
                              <Switch
                                checked={row.enabled}
                                onCheckedChange={(v) => setInvMap({ ...invMap, [paper]: { ...row, enabled: v } })}
                              />
                            </label>

                            <div className="mt-4 grid gap-3 sm:grid-cols-2">
                              {(
                                [
                                  ["show_logo", "Show logo"],
                                  ["show_address", "Show address"],
                                  ["show_phone", "Show phone"],
                                  ["show_email", "Show email"],
                                  ["show_website", "Show website"],
                                  ["show_tax", "Show tax details"],
                                  ["show_vehicle", "Show vehicle info"],
                                  ["show_discount_column", "Show discount column"],
                                  ["show_payment_info", "Show payment summary"],
                                  ["show_bank_details", "Show bank details"],
                                  ["show_signature", "Show signature line"],
                                  ["show_terms", "Show terms"],
                                ] as const
                              ).map(([key, label]) => (
                                <label
                                  key={key}
                                  className="flex items-center justify-between rounded-xl border border-border px-4 py-3"
                                >
                                  <span className="text-sm font-medium">{label}</span>
                                  <Switch
                                    checked={row[key]}
                                    onCheckedChange={(v) => setInvMap({ ...invMap, [paper]: { ...row, [key]: v } })}
                                  />
                                </label>
                              ))}
                            </div>
                          </SectionCard>

                          <SectionCard title="Notes, payment & terms">
                            <div className="grid gap-4">
                              <div className="space-y-2">
                                <Label>Header note</Label>
                                <Input
                                  value={row.header_note ?? ""}
                                  onChange={(e) => setInvMap({ ...invMap, [paper]: { ...row, header_note: e.target.value } })}
                                />
                              </div>
                              <div className="space-y-2">
                                <Label>Footer note</Label>
                                <Input
                                  value={row.footer_note ?? ""}
                                  onChange={(e) => setInvMap({ ...invMap, [paper]: { ...row, footer_note: e.target.value } })}
                                />
                              </div>
                              <div className="space-y-2">
                                <Label>Payment information</Label>
                                <Textarea
                                  value={row.payment_info ?? ""}
                                  onChange={(e) => setInvMap({ ...invMap, [paper]: { ...row, payment_info: e.target.value } })}
                                />
                              </div>
                              <div className="space-y-2">
                                <Label>Bank details</Label>
                                <Textarea
                                  value={row.bank_details ?? ""}
                                  onChange={(e) => setInvMap({ ...invMap, [paper]: { ...row, bank_details: e.target.value } })}
                                />
                              </div>
                              <div className="space-y-2">
                                <Label>Terms &amp; conditions</Label>
                                <Textarea
                                  value={row.terms ?? ""}
                                  onChange={(e) => setInvMap({ ...invMap, [paper]: { ...row, terms: e.target.value } })}
                                />
                              </div>
                            </div>
                          </SectionCard>
                        </div>

                        <SectionCard title="Live preview" description={`${paper} · ${row.design}`}>
                          <InvoicePreview settings={row} sys={sys} />
                        </SectionCard>
                      </div>

                      {editable ? (
                        <Button onClick={() => saveInv.mutate(paper)} disabled={saveInv.isPending}>
                          <Save className="mr-2 size-4" /> Save {paper} settings
                        </Button>
                      ) : null}
                    </>
                  )}
                </TabsContent>
              );
            })}
          </Tabs>
        </TabsContent>

        <TabsContent value="account" className="mt-5 space-y-5">
          <SectionCard title="My account" description={profile?.email ?? ""}>
            <div className="grid max-w-lg gap-4">
              <div className="space-y-2">
                <Label>Username</Label>
                <Input value={username} onChange={(e) => setUsername(e.target.value)} />
              </div>
              <div className="space-y-2">
                <Label>Full name</Label>
                <Input value={fullName} onChange={(e) => setFullName(e.target.value)} />
              </div>
              <div className="space-y-2">
                <Label>Phone</Label>
                <Input value={phone} onChange={(e) => setPhone(e.target.value)} />
              </div>
              <Button className="w-fit" onClick={() => saveProfile.mutate()} disabled={saveProfile.isPending}>
                <Save className="mr-2 size-4" /> Update profile
              </Button>
            </div>
          </SectionCard>

          <SectionCard title="Change password">
            <div className="flex max-w-lg flex-wrap items-end gap-3">
              <div className="w-64 space-y-2">
                <Label>New password</Label>
                <Input
                  type="password"
                  value={newPassword}
                  placeholder="min. 6 characters"
                  onChange={(e) => setNewPassword(e.target.value)}
                />
              </div>
              <Button variant="outline" disabled={changeOwnPassword.isPending} onClick={() => changeOwnPassword.mutate()}>
                <KeyRound className="mr-2 size-4" /> Update password
              </Button>
            </div>
          </SectionCard>
        </TabsContent>
      </Tabs>
    </div>
  );
}

function InvoicePreview({ settings, sys }: { settings: InvoiceSettings; sys: SystemSettings }) {
  const color = settings.primary_color;
  const name = settings.company_name_override || sys.company_name;
  const items = [
    { name: "Brake Pad Set — Front", qty: 2, price: 4500 },
    { name: "Engine Oil 5W-30 (4L)", qty: 1, price: 6800 },
  ];
  const subtotal = items.reduce((s, i) => s + i.qty * i.price, 0);
  const tax = settings.show_tax ? Math.round(subtotal * 0.17) : 0;

  return (
    <div
      className={cn(
        "overflow-hidden rounded-xl border bg-background p-4 text-[11px] shadow-sm transition-all",
        settings.design === "design2" && "font-serif",
      )}
      style={settings.design === "design3" ? {} : { borderTop: `4px solid ${color}` }}
    >
      <div className={cn("flex items-start justify-between gap-3", settings.design === "design2" && "text-center")}>
        <div className="flex items-center gap-2">
          {settings.show_logo && sys.logo_data ? (
            <img src={sys.logo_data} alt="" className="size-8 object-contain" />
          ) : null}
          <div>
            <p className="text-sm font-semibold" style={{ color: settings.design === "design3" ? undefined : color }}>
              {name}
            </p>
            {settings.show_address ? <p className="text-muted-foreground">{sys.company_address ?? "Shop address"}</p> : null}
            {settings.show_phone ? <p className="text-muted-foreground">{sys.company_phone ?? "+92 300 0000000"}</p> : null}
            {settings.show_email ? <p className="text-muted-foreground">{sys.company_email ?? "shop@example.com"}</p> : null}
            {settings.show_website ? <p className="text-muted-foreground">{sys.company_website ?? "example.com"}</p> : null}
          </div>
        </div>
        <div className="text-right">
          <p className="font-semibold">INVOICE</p>
          <p className="text-muted-foreground">{sys.invoice_prefix}-2026-000123</p>
        </div>
      </div>

      {settings.header_note ? <p className="mt-2 text-muted-foreground">{settings.header_note}</p> : null}

      <div className="mt-3 grid grid-cols-2 gap-2">
        <div>
          <p className="font-medium">Bill to</p>
          <p className="text-muted-foreground">Ahmed Raza · +92 321 1234567</p>
          {settings.show_vehicle ? <p className="text-muted-foreground">Toyota Corolla 2018 · ABC-123</p> : null}
        </div>
        <div className="text-right text-muted-foreground">Date: 18 Aug 2026</div>
      </div>

      <table className="mt-3 w-full">
        <thead>
          <tr style={{ background: `${color}1a` }}>
            <th className="p-1 text-left">Item</th>
            <th className="p-1 text-right">Qty</th>
            <th className="p-1 text-right">Price</th>
            {settings.show_discount_column ? <th className="p-1 text-right">Disc</th> : null}
            <th className="p-1 text-right">Total</th>
          </tr>
        </thead>
        <tbody>
          {items.map((i) => (
            <tr key={i.name} className="border-b">
              <td className="p-1">{i.name}</td>
              <td className="p-1 text-right">{i.qty}</td>
              <td className="p-1 text-right">{money(i.price)}</td>
              {settings.show_discount_column ? <td className="p-1 text-right">0</td> : null}
              <td className="p-1 text-right">{money(i.qty * i.price)}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <div className="mt-2 ml-auto w-40 space-y-1">
        <div className="flex justify-between">
          <span className="text-muted-foreground">Subtotal</span>
          <span>{money(subtotal)}</span>
        </div>
        {settings.show_tax ? (
          <div className="flex justify-between">
            <span className="text-muted-foreground">Tax</span>
            <span>{money(tax)}</span>
          </div>
        ) : null}
        <div className="flex justify-between font-semibold" style={{ color }}>
          <span>Total</span>
          <span>{money(subtotal + tax)}</span>
        </div>
      </div>

      {settings.show_payment_info && settings.payment_info ? (
        <p className="mt-2 text-muted-foreground">{settings.payment_info}</p>
      ) : null}
      {settings.show_bank_details && settings.bank_details ? (
        <p className="mt-1 text-muted-foreground">{settings.bank_details}</p>
      ) : null}
      {settings.show_terms && settings.terms ? <p className="mt-2 text-muted-foreground">{settings.terms}</p> : null}
      {settings.show_signature ? (
        <div className="mt-6 flex justify-end">
          <div className="w-32 border-t pt-1 text-center text-muted-foreground">Authorised sign</div>
        </div>
      ) : null}
      {settings.footer_note ? (
        <p className="mt-3 text-center text-muted-foreground">{settings.footer_note}</p>
      ) : null}
    </div>
  );
}
