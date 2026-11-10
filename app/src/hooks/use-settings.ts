import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { api } from "@/lib/api-client";
import { setCurrencySymbol } from "@/lib/format";

export interface SystemSettings {
  id: boolean;
  company_name: string;
  company_address: string | null;
  company_phone: string | null;
  company_email: string | null;
  company_website: string | null;
  tax_number: string | null;
  logo_data: string | null;
  favicon_data: string | null;
  currency_symbol: string;
  currency_code: string;
  default_theme: string;
  accent_color: string;
  tax_enabled: boolean;
  default_tax_rate: number;
  invoice_prefix: string;
  low_stock_default: number;
  whatsapp_enabled: boolean;
}

export interface InvoiceSettings {
  paper_size: "A4" | "A5";
  design: string;
  primary_color: string;
  show_logo: boolean;
  show_address: boolean;
  show_phone: boolean;
  show_email: boolean;
  show_website: boolean;
  show_vehicle: boolean;
  show_tax: boolean;
  header_note: string | null;
  footer_note: string | null;
  terms: string | null;
}

export function useSettings() {
  const query = useQuery({
    queryKey: ["system_settings"],
    queryFn: async () => {
      const { data, error } = await api.from("system_settings").select("*").maybeSingle();
      if (error) throw error;
      return data as unknown as SystemSettings | null;
    },
    staleTime: 60_000,
  });

  useEffect(() => {
    if (!query.data) return;
    setCurrencySymbol(query.data.currency_symbol);
    if (query.data.favicon_data) {
      let link = document.querySelector<HTMLLinkElement>("link[rel='icon']");
      if (!link) {
        link = document.createElement("link");
        link.rel = "icon";
        document.head.appendChild(link);
      }
      link.href = query.data.favicon_data;
    }
  }, [query.data]);

  return query;
}

export function useInvoiceSettings() {
  return useQuery({
    queryKey: ["invoice_settings"],
    queryFn: async () => {
      const { data, error } = await api.from("invoice_settings").select("*");
      if (error) throw error;
      return (data ?? []) as unknown as InvoiceSettings[];
    },
    staleTime: 60_000,
  });
}

export function useInvalidate() {
  const qc = useQueryClient();
  return (...keys: string[]) => keys.forEach((k) => void qc.invalidateQueries({ queryKey: [k] }));
}
