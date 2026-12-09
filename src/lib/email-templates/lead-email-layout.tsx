import { Body, Button, Container, Head, Html, Link, Preview, Section, Text } from "@react-email/components";
import { renderTemplate, type LeadEmailKey } from "@/lib/rules";
import { LEAD_EMAIL_DEFAULTS } from "./lead-texts";

export interface LeadEmailProps {
  nombre?: string;
  fecha_boda?: string | null;
  /** Texts edited by the team in "Plantillas de email"; the defaults are used when missing. */
  asunto?: string;
  texto?: string;
}

const REPLY_URL = "mailto:hola@momento280.com";
const WHATSAPP_URL = "https://wa.me/34687816844";

function vars(props: LeadEmailProps) {
  return { nombre: props.nombre?.trim() || "pareja", fecha_boda: props.fecha_boda ?? null };
}

export function leadEmailSubject(key: LeadEmailKey, props: LeadEmailProps): string {
  return renderTemplate(props.asunto?.trim() || LEAD_EMAIL_DEFAULTS[key].subject, vars(props));
}

export function LeadEmail({
  templateKey,
  cta,
  whatsapp = false,
  ...props
}: LeadEmailProps & { templateKey: LeadEmailKey; cta: string; whatsapp?: boolean }) {
  const body = renderTemplate(props.texto?.trim() || LEAD_EMAIL_DEFAULTS[templateKey].body, vars(props));
  const paragraphs = body.split(/\n\s*\n/).filter((p) => p.trim());
  return (
    <Html lang="es" dir="ltr">
      <Head />
      <Preview>{paragraphs[1] ?? paragraphs[0] ?? "Momento280"}</Preview>
      <Body style={main}>
        <Container style={container}>
          <Section style={header}>
            <Text style={brand}>MOMENTO280</Text>
            <Text style={tagline}>Cartelería y papelería para bodas</Text>
          </Section>
          <Section style={goldRule} />
          <Section style={content}>
            {paragraphs.map((p, i) => (
              <Text key={i} style={paragraph}>
                {p}
              </Text>
            ))}
            <Section style={actions}>
              <Button href={REPLY_URL} style={button}>
                {cta}
              </Button>
            </Section>
            {whatsapp && (
              <Text style={secondary}>
                ¿Preferís WhatsApp?{" "}
                <Link href={WHATSAPP_URL} style={link}>
                  Escribidnos aquí
                </Link>
              </Text>
            )}
          </Section>
          <Section style={footer}>
            <Text style={footerText}>
              Momento280 ·{" "}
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
const paragraph = { color: "#2b2b2b", fontSize: "15px", lineHeight: "24px", margin: "0 0 18px", whiteSpace: "pre-line" as const };
const actions = { padding: "8px 0 18px" };
const button = {
  backgroundColor: NAVY,
  color: "#ffffff",
  fontSize: "14px",
  letterSpacing: "0.5px",
  padding: "13px 26px",
  borderRadius: "4px",
  textDecoration: "none",
};
const secondary = { color: "#6b6b6b", fontSize: "14px", lineHeight: "22px", margin: "0 0 18px" };
const link = { color: "#9a7b3f", textDecoration: "underline" };
const footer = { borderTop: "1px solid #ececec", padding: "18px 36px" };
const footerText = { color: "#8a8a8a", fontSize: "12px", margin: "0", textAlign: "center" as const };
const footerLink = { color: "#8a8a8a", textDecoration: "underline" };
