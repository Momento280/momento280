import type { ReactNode } from "react";
import { Body, Button, Container, Head, Html, Link, Preview, Section, Text } from "@react-email/components";

/** Address shown in the emails to prospects and the one that receives their replies. */
export const BUDGET_CONTACT_EMAIL = "hola@momento280.com";
export const WHATSAPP_URL = "https://wa.me/34687816844";

/** Shared look of the emails to prospects: navy header, gold rule, signature and legal footer. */
export function ProspectEmail({
  preview,
  nombre,
  children,
}: {
  preview: string;
  nombre?: string | undefined;
  children: ReactNode;
}) {
  return (
    <Html lang="es" dir="ltr">
      <Head />
      <Preview>{preview}</Preview>
      <Body style={main}>
        <Container style={container}>
          <Section style={header}>
            <Text style={brand}>MOMENTO280</Text>
            <Text style={tagline}>Cartelería y papelería para bodas</Text>
          </Section>
          <Section style={goldRule} />
          <Section style={content}>
            <Text style={paragraph}>Hola{nombre?.trim() ? ` ${nombre.trim()}` : ""},</Text>
            {children}
            <Text style={paragraph}>
              Un abrazo,
              <br />
              Equipo Momento280
            </Text>
          </Section>
          <Section style={footer}>
            <Text style={footerText}>
              MOMENTO 280 S.L. ·{" "}
              <Link href="https://www.momento280.com" style={footerLink}>
                www.momento280.com
              </Link>
            </Text>
          </Section>
        </Container>
      </Body>
    </Html>
  );
}

/** The button that opens the client's public budget. */
export function BudgetButton({ enlace }: { enlace?: string | undefined }) {
  if (!enlace) return null;
  return (
    <Section style={actions}>
      <Button href={enlace} style={button}>
        Ver presupuesto
      </Button>
    </Section>
  );
}

const NAVY = "#1a1a2e";
const GOLD = "#C9A96E";
const sans = "'Helvetica Neue', Helvetica, Arial, sans-serif";

const main = { backgroundColor: "#ffffff", fontFamily: sans, margin: "0", padding: "24px 0" };
const container = { maxWidth: "560px", margin: "0 auto", border: "1px solid #ececec" };
const header = { backgroundColor: NAVY, padding: "32px 36px 28px", textAlign: "center" as const };
const brand = { color: "#ffffff", fontSize: "22px", letterSpacing: "6px", fontWeight: 400, margin: "0" };
const tagline = { color: "#d9d9e3", fontSize: "12px", letterSpacing: "1.5px", margin: "8px 0 0" };
const goldRule = { backgroundColor: GOLD, height: "3px", lineHeight: "3px", fontSize: "1px" };
const content = { padding: "32px 36px 12px" };
export const paragraph = { color: "#2b2b2b", fontSize: "15px", lineHeight: "24px", margin: "0 0 18px" };
const actions = { padding: "4px 0 22px" };
const button = {
  backgroundColor: NAVY,
  color: "#ffffff",
  fontSize: "14px",
  letterSpacing: "0.5px",
  padding: "13px 26px",
  borderRadius: "4px",
  textDecoration: "none",
};
export const link = { color: "#9a7b3f", textDecoration: "underline" };
const footer = { borderTop: "1px solid #ececec", padding: "18px 36px" };
const footerText = { color: "#8a8a8a", fontSize: "12px", margin: "0", textAlign: "center" as const };
const footerLink = { color: "#8a8a8a", textDecoration: "underline" };
